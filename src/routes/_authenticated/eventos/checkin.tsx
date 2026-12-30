import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  QrCode,
  Search,
  UserPlus,
  Undo2,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Field, PillButton, TextInput } from "@/components/cadastro/ui";
import { SelectCampo } from "@/components/crm/campos";
import { AvatarIniciais, PageHeader, StatCard, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import { registrarAuditoria } from "@/lib/auditoria";
import { hojeISO, iniciais } from "@/lib/ebd";
import {
  carregarEventos,
  carregarInscricoes,
  MOTIVOS_ENTRADA_NA_HORA,
  podeFazerCheckin,
  situacaoPresenca,
  SITUACAO_PRESENCA,
  taxaFormatada,
  type Evento,
  type Inscricao,
} from "@/lib/eventos";
import { dataParaBR, hora, mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/eventos/checkin")({
  head: () => ({
    meta: [
      { title: "Check-in — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Confirme a presença de quem chegou ao evento." },
      { property: "og:title", content: "Check-in — AD CRM" },
      { property: "og:description", content: "Confirme a presença de quem chegou ao evento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkin,
});

type Filtro = "todos" | "aguardando" | "presentes" | "na_hora";

/** Retorno do último check-in, mostrado em destaque no topo. */
type Aviso = { tipo: "ok" | "atencao" | "erro"; titulo: string; detalhe?: string | undefined };

/** Mensagens das funções de check-in já vêm escritas para a pessoa. */
function erroDoCheckin(e: unknown): string {
  const erro = e as { code?: string; message?: string } | null;
  if (erro?.code && ["P0001", "P0002", "22023", "42501"].includes(erro.code) && erro.message) {
    return erro.message;
  }
  if (erro?.code === "PGRST202" || erro?.code === "42883") {
    return "O check-in ainda não existe no banco. Peça para aplicar a migração evento_presenca.";
  }
  return mensagemErro(e);
}

/** Linha devolvida pelas funções do banco, no formato das inscrições da tela. */
const comoInscricao = (linha: unknown) => linha as Inscricao;

// O SQL aceita NULL nestes parâmetros, mas o gerador de tipos não marca
// argumentos de funções como anuláveis. O valor enviado continua sendo NULL.
const argumentoNulo = null as unknown as string;

function Checkin() {
  const queryClient = useQueryClient();
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "eventos" }, acesso);
  const gerencia = podeVer({ tipo: "modulo", modulo: "eventos_gerenciar" }, acesso);

  const [userId, setUserId] = useState<string | null>(null);
  const [eventoId, setEventoId] = useState("");
  const [codigo, setCodigo] = useState("");
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [lendo, setLendo] = useState(false);
  const [naHora, setNaHora] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user?.id ?? null));
  }, []);

  const eventosConsulta = useQuery({
    queryKey: ["eventos", userId],
    enabled: pode && userId !== null,
    queryFn: () => carregarEventos(userId),
  });

  // Eventos em que esta conta faz o check-in: hoje primeiro, depois os próximos
  // e por último os que passaram há até 30 dias (para corrigir presença).
  const eventos = useMemo(() => {
    const hoje = hojeISO();
    const limite = new Date();
    limite.setDate(limite.getDate() - 30);
    const desde = limite.toISOString().slice(0, 10);
    const conta = { userId, isAdmin: acesso?.isAdmin ?? false, gerenciaEventos: gerencia };
    const peso = (e: Evento) => (e.data === hoje ? 0 : e.data > hoje ? 1 : 2);
    return (eventosConsulta.data ?? [])
      .filter((e) => e.status !== "cancelado" && e.data >= desde)
      .filter((e) => podeFazerCheckin(e, conta))
      .sort(
        (a, b) =>
          peso(a) - peso(b) ||
          (peso(a) === 2 ? b.data.localeCompare(a.data) : a.data.localeCompare(b.data)),
      );
  }, [eventosConsulta.data, userId, acesso?.isAdmin, gerencia]);

  const evento = eventos.find((e) => e.id === eventoId) ?? eventos[0] ?? null;

  const inscricoesConsulta = useQuery({
    queryKey: ["evento-inscritos", evento?.id],
    enabled: evento !== null,
    queryFn: () => carregarInscricoes(evento!.id),
  });
  const inscricoes = useMemo(
    () => (inscricoesConsulta.data ?? []).filter((i) => i.status === "confirmada"),
    [inscricoesConsulta.data],
  );

  const atualizar = async () => {
    await queryClient.invalidateQueries({ queryKey: ["evento-inscritos", evento?.id] });
    await queryClient.invalidateQueries({ queryKey: ["eventos"] });
  };

  /** Aviso depois de marcar presença, com alerta de PIX pendente. */
  const avisarPresenca = (i: Inscricao, jaEstava: boolean) => {
    if (i.pagamento === "pendente") {
      setAviso({
        tipo: "atencao",
        titulo: `${i.nome}: presença confirmada`,
        detalhe:
          "O PIX desta inscrição ainda não foi aprovado. Avise o aprovador do evento para conferir o pagamento.",
      });
      return;
    }
    setAviso({
      tipo: "ok",
      titulo: jaEstava ? `${i.nome} já estava com presença` : `${i.nome}: presença confirmada`,
      detalhe: i.origem === "na_hora" ? "Entrada registrada sem inscrição." : undefined,
    });
  };

  const porCodigo = useMutation({
    mutationFn: async (valor: string) => {
      const limpo = valor.replace(/\D/g, "");
      if (limpo.length < 6) throw { code: "22023", message: "Digite o código do comprovante." };
      const jaEstava = inscricoes.find((i) => i.codigo === limpo)?.presenca === "presente";
      const { data, error } = await supabase.rpc("evento_checkin_codigo", {
        _evento_id: evento!.id,
        _codigo: limpo,
      });
      if (error) throw error;
      return { inscricao: comoInscricao(data), jaEstava };
    },
    onSuccess: async ({ inscricao, jaEstava }) => {
      setCodigo("");
      avisarPresenca(inscricao, jaEstava);
      await atualizar();
    },
    onError: (e) => setAviso({ tipo: "erro", titulo: erroDoCheckin(e) }),
  });

  const marcar = useMutation({
    mutationFn: async ({ i, presente }: { i: Inscricao; presente: boolean }) => {
      const { data, error } = await supabase.rpc("evento_marcar_presenca", {
        _inscricao_id: i.id,
        _presenca: presente ? "presente" : argumentoNulo,
      });
      if (error) throw error;
      return { inscricao: comoInscricao(data), presente };
    },
    onSuccess: async ({ inscricao, presente }) => {
      if (presente) avisarPresenca(inscricao, false);
      else setAviso({ tipo: "ok", titulo: `Presença de ${inscricao.nome} desfeita` });
      await atualizar();
    },
    onError: (e) => setAviso({ tipo: "erro", titulo: erroDoCheckin(e) }),
  });

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return inscricoes
      .filter((i) => {
        if (filtro === "presentes") return i.presenca === "presente";
        if (filtro === "aguardando") return i.presenca !== "presente";
        if (filtro === "na_hora") return i.origem === "na_hora";
        return true;
      })
      .filter(
        (i) =>
          !termo || [i.nome, i.email, i.codigo ?? ""].some((v) => v.toLowerCase().includes(termo)),
      );
  }, [inscricoes, busca, filtro]);

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Check-in" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Check-in" />
        <SemPermissao mensagem="Sua conta não tem acesso aos eventos do ministério." />
      </>
    );
  }

  const presentes = inscricoes.filter((i) => i.presenca === "presente").length;
  const reservas = inscricoes.filter((i) => i.origem === "reserva").length;
  const entradasNaHora = inscricoes.filter((i) => i.origem === "na_hora").length;
  const faltam = inscricoes.length - presentes;
  const percentual = inscricoes.length ? Math.round((presentes / inscricoes.length) * 100) : 0;

  return (
    <>
      <PageHeader
        titulo="Check-in"
        descricao="Confirme quem chegou: leia o QR code do comprovante, digite o código ou busque pelo nome."
      />

      {eventosConsulta.isLoading ? (
        <Carregando />
      ) : eventos.length === 0 ? (
        <div className="rounded-[20px] border border-jt-line bg-jt-panel">
          <VazioBloco>
            Nenhum evento para fazer check-in. Você aparece aqui quando for escolhido como
            responsável pelo check-in de um evento.
          </VazioBloco>
        </div>
      ) : (
        <>
          <div className="mb-4 max-w-xl">
            <SelectCampo
              opcoes={eventos.map((e) => ({
                valor: e.id,
                rotulo: `${e.titulo} · ${dataParaBR(e.data)} ${hora(e.hora_inicio)}`,
              }))}
              valor={evento?.id ?? ""}
              onValueChange={(v) => {
                setEventoId(v);
                setAviso(null);
              }}
              placeholder="Escolha o evento"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              icone={CheckCircle2}
              rotulo="Presentes"
              valor={`${presentes} de ${inscricoes.length}`}
              rodape={`${percentual}% de comparecimento até agora`}
            >
              <div
                className="mt-4 h-1.5 overflow-hidden rounded-full bg-jt-panel-2"
                role="progressbar"
                aria-valuenow={percentual}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Comparecimento"
              >
                <div
                  className="h-full rounded-full bg-jt-success transition-[width] duration-500"
                  style={{ width: `${percentual}%` }}
                />
              </div>
            </StatCard>
            <StatCard
              icone={QrCode}
              rotulo="Ainda não chegaram"
              valor={String(faltam)}
              rodape={`${reservas} inscrição(ões) feitas antes do evento`}
            />
            <StatCard
              icone={UserPlus}
              rotulo="Entradas sem inscrição"
              valor={String(entradasNaHora)}
              rodape="Registradas na hora, com o motivo"
            />
          </div>

          <section className="mt-4 rounded-[20px] border border-jt-line bg-jt-panel p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
              <form
                className="flex flex-1 items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  porCodigo.mutate(codigo);
                }}
              >
                <div className="flex-1">
                  <Field label="Código do comprovante">
                    <TextInput
                      inputMode="numeric"
                      autoComplete="off"
                      value={codigo}
                      onValueChange={(v) => setCodigo(v.replace(/\D/g, "").slice(0, 13))}
                      placeholder="13 dígitos"
                    />
                  </Field>
                </div>
                <PillButton type="submit" disabled={porCodigo.isPending} className="h-10">
                  {porCodigo.isPending ? "Conferindo…" : "Confirmar"}
                </PillButton>
              </form>
              <div className="flex gap-2">
                <PillButton variante="outline" className="h-10" onClick={() => setLendo(true)}>
                  <Camera className="h-4 w-4" aria-hidden /> Ler QR code
                </PillButton>
                <PillButton variante="outline" className="h-10" onClick={() => setNaHora(true)}>
                  <UserPlus className="h-4 w-4" aria-hidden /> Sem inscrição
                </PillButton>
              </div>
            </div>

            {aviso ? (
              <div
                role="status"
                className={cn(
                  "mt-4 flex items-start gap-3 rounded-xl border p-3 text-sm",
                  aviso.tipo === "ok" &&
                    "border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200",
                  aviso.tipo === "atencao" &&
                    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
                  aviso.tipo === "erro" &&
                    "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200",
                )}
              >
                {aviso.tipo === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                ) : aviso.tipo === "atencao" ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                )}
                <div>
                  <p className="font-medium">{aviso.titulo}</p>
                  {aviso.detalhe ? (
                    <p className="mt-0.5 text-xs opacity-90">{aviso.detalhe}</p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>

          <section className="mt-4 overflow-hidden rounded-[20px] border border-jt-line bg-jt-panel shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center gap-2 border-b border-jt-line p-3">
              <div className="relative w-full max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-jt-muted"
                  aria-hidden
                />
                <input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar pelo nome…"
                  aria-label="Buscar inscrito pelo nome"
                  className="h-9 w-full rounded-full border border-jt-line bg-jt-panel-2 pl-8 pr-3 text-sm text-jt-text placeholder:text-jt-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold"
                />
              </div>
              <div className="inline-flex flex-wrap rounded-full border border-jt-line bg-jt-panel-2 p-1">
                {(
                  [
                    ["todos", "Todos", inscricoes.length],
                    ["aguardando", "Não chegaram", faltam],
                    ["presentes", "Presentes", presentes],
                    ["na_hora", "Sem inscrição", entradasNaHora],
                  ] as const
                ).map(([chave, rotulo, total]) => (
                  <button
                    key={chave}
                    type="button"
                    aria-pressed={filtro === chave}
                    onClick={() => setFiltro(chave)}
                    className={cn(
                      "min-h-8 rounded-full px-3 text-xs font-medium transition",
                      filtro === chave
                        ? "bg-jt-blue text-white"
                        : "text-jt-muted hover:text-jt-text",
                    )}
                  >
                    {rotulo} <span className="num opacity-70">{total}</span>
                  </button>
                ))}
              </div>
            </div>

            {inscricoesConsulta.isLoading ? (
              <VazioBloco>Carregando…</VazioBloco>
            ) : lista.length === 0 ? (
              <VazioBloco>
                {inscricoes.length === 0
                  ? "Ninguém inscrito ainda. Quem chegar sem inscrição entra pelo botão “Sem inscrição”."
                  : "Ninguém nesta lista."}
              </VazioBloco>
            ) : (
              <ul className="divide-y divide-jt-line">
                {lista.map((i) => {
                  const situacao = evento ? situacaoPresenca(i, evento) : "aguardando";
                  const presente = i.presenca === "presente";
                  return (
                    <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <AvatarIniciais texto={iniciais(i.nome)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-jt-text">{i.nome}</p>
                        <p className="num truncate text-xs text-jt-muted">
                          {presente && i.presenca_em
                            ? `Chegou às ${new Date(i.presenca_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}${i.presenca_por_nome ? ` · marcado por ${i.presenca_por_nome}` : ""}`
                            : (i.email || "sem e-mail") + (i.codigo ? ` · ${i.codigo}` : "")}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {i.origem === "na_hora" ? (
                          <Badge
                            title={i.excecao_motivo ?? undefined}
                            className="border-transparent bg-violet-50 font-normal text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
                          >
                            Sem inscrição
                          </Badge>
                        ) : null}
                        {i.pagamento === "pendente" ? (
                          <Badge className="border-transparent bg-amber-50 font-normal text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                            PIX pendente
                          </Badge>
                        ) : null}
                        <Badge
                          className={cn(
                            "border-transparent font-normal",
                            SITUACAO_PRESENCA[situacao].classe,
                          )}
                        >
                          {SITUACAO_PRESENCA[situacao].rotulo}
                        </Badge>
                      </div>
                      {presente ? (
                        <button
                          type="button"
                          disabled={marcar.isPending}
                          onClick={() => marcar.mutate({ i, presente: false })}
                          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-jt-muted transition hover:bg-jt-panel-2 hover:text-jt-coral disabled:opacity-40"
                        >
                          <Undo2 className="h-3.5 w-3.5" aria-hidden /> Desfazer
                        </button>
                      ) : (
                        <PillButton
                          disabled={marcar.isPending}
                          onClick={() => marcar.mutate({ i, presente: true })}
                          className="h-8 rounded-full px-3 text-xs"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Presente
                        </PillButton>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <LeitorQrDialog
        aberto={lendo}
        onFechar={() => setLendo(false)}
        onLido={(valor) => {
          setLendo(false);
          porCodigo.mutate(valor);
        }}
      />

      {evento ? (
        <EntradaNaHoraDialog
          aberto={naHora}
          evento={evento}
          onFechar={() => setNaHora(false)}
          onRegistrado={async (i) => {
            setNaHora(false);
            avisarPresenca(i, false);
            await atualizar();
          }}
        />
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Leitura do QR code pela câmera                                      */
/* ------------------------------------------------------------------ */

/** Leitor nativo do navegador (Chrome/Edge no Android e no computador). */
type DetectorDeCodigo = {
  detect: (fonte: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
};
type ConstrutorDetector = new (opcoes: { formats: string[] }) => DetectorDeCodigo;

function construtorDetector(): ConstrutorDetector | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { BarcodeDetector?: ConstrutorDetector }).BarcodeDetector ?? null;
}

function LeitorQrDialog({
  aberto,
  onFechar,
  onLido,
}: {
  aberto: boolean;
  onFechar: () => void;
  onLido: (valor: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState("");
  const onLidoRef = useRef(onLido);
  onLidoRef.current = onLido;

  useEffect(() => {
    if (!aberto) return;
    const Detector = construtorDetector();
    if (!Detector) {
      setErro(
        "Este navegador não lê QR code pela câmera. Use o Chrome no Android ou digite o código do comprovante.",
      );
      return;
    }
    setErro("");
    let ativo = true;
    let fluxo: MediaStream | null = null;
    let temporizador: ReturnType<typeof setTimeout> | null = null;
    const detector = new Detector({ formats: ["qr_code"] });

    const procurar = async () => {
      if (!ativo || !video.current) return;
      try {
        const achados = await detector.detect(video.current);
        const valor = achados[0]?.rawValue?.replace(/\D/g, "");
        if (valor) {
          ativo = false;
          onLidoRef.current(valor);
          return;
        }
      } catch {
        // Quadro ainda não pronto: tenta de novo.
      }
      temporizador = setTimeout(procurar, 250);
    };

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (stream) => {
        if (!ativo) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        fluxo = stream;
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play().catch(() => undefined);
        }
        void procurar();
      })
      .catch(() =>
        setErro("Não foi possível abrir a câmera. Libere o acesso à câmera ou digite o código."),
      );

    return () => {
      ativo = false;
      if (temporizador) clearTimeout(temporizador);
      fluxo?.getTracks().forEach((t) => t.stop());
    };
  }, [aberto]);

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="border-jt-line bg-jt-panel text-jt-text sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <QrCode className="h-5 w-5 text-jt-gold" aria-hidden /> Ler QR code
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            Aponte a câmera para o QR code do comprovante. A presença é confirmada sozinha.
          </DialogDescription>
        </DialogHeader>
        {erro ? (
          <p className="rounded-xl bg-jt-panel-2 p-4 text-sm text-jt-muted">{erro}</p>
        ) : (
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video ref={video} className="aspect-square w-full object-cover" muted playsInline />
            <div
              className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-white/80"
              aria-hidden
            />
          </div>
        )}
        <DialogFooter>
          <PillButton variante="ghost" onClick={onFechar}>
            Fechar
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Entrada sem inscrição (fluxo de exceção)                            */
/* ------------------------------------------------------------------ */

function EntradaNaHoraDialog({
  aberto,
  evento,
  onFechar,
  onRegistrado,
}: {
  aberto: boolean;
  evento: Evento;
  onFechar: () => void;
  onRegistrado: (i: Inscricao) => void;
}) {
  const [membro, setMembro] = useState(true);
  const [termo, setTermo] = useState("");
  const [escolhido, setEscolhido] = useState<{ id: string; nome: string; email: string } | null>(
    null,
  );
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [motivo, setMotivo] = useState("");
  const [detalhe, setDetalhe] = useState("");
  const [erro, setErro] = useState("");
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);

  // Ao abrir, começa limpo.
  const chave = aberto ? evento.id : null;
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setMembro(true);
    setTermo("");
    setEscolhido(null);
    setNome("");
    setEmail("");
    setMotivo("");
    setDetalhe("");
    setErro("");
  }

  const busca = useQuery({
    queryKey: ["evento-buscar-membros", evento.id, termo.trim()],
    enabled: aberto && membro && !escolhido && termo.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("evento_buscar_membros", {
        _evento_id: evento.id,
        _termo: termo.trim(),
      });
      if (error) throw error;
      return data ?? [];
    },
  });

  const registrar = useMutation({
    mutationFn: async () => {
      const textoMotivo =
        motivo === "Outro" ? detalhe.trim() : [motivo, detalhe.trim()].filter(Boolean).join(" · ");
      if (!motivo || !textoMotivo) throw { code: "22023", message: "Informe o motivo da entrada." };
      if (membro && !escolhido) throw { code: "22023", message: "Escolha o membro na busca." };
      if (!membro && !nome.trim())
        throw { code: "22023", message: "Informe o nome de quem chegou." };

      const { data, error } = await supabase.rpc("evento_registrar_na_hora", {
        _evento_id: evento.id,
        _cadastro_id: membro ? (escolhido?.id ?? argumentoNulo) : argumentoNulo,
        _nome: membro ? argumentoNulo : nome.trim(),
        _email: membro ? argumentoNulo : email.trim() || argumentoNulo,
        _motivo: textoMotivo,
      });
      if (error) throw error;
      const inscricao = comoInscricao(data);
      // Se a pessoa já tinha inscrição, o banco só marcou a presença: não é exceção.
      if (inscricao.origem !== "na_hora") return inscricao;
      await registrarAuditoria({
        acao: "registrou entrada sem inscrição",
        entidade: "evento",
        entidadeId: evento.id,
        detalhe: `${inscricao.nome} · ${evento.titulo} · ${textoMotivo}`,
      });
      return inscricao;
    },
    onSuccess: (i) => onRegistrado(i),
    onError: (e) => setErro(erroDoCheckin(e)),
  });

  const pago = evento.taxa != null && evento.taxa > 0;

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <UserPlus className="h-5 w-5 text-jt-gold" aria-hidden /> Entrada sem inscrição
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            Use só para quem chegou sem inscrição. A entrada fica marcada como exceção no relatório,
            com o motivo e quem registrou.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="inline-flex rounded-full border border-jt-line bg-jt-panel-2 p-1">
            {(
              [
                [true, "É membro"],
                [false, "Não é membro"],
              ] as const
            ).map(([valor, rotulo]) => (
              <button
                key={String(valor)}
                type="button"
                aria-pressed={membro === valor}
                onClick={() => {
                  setMembro(valor);
                  setErro("");
                }}
                className={cn(
                  "min-h-8 rounded-full px-4 text-xs font-medium transition",
                  membro === valor ? "bg-jt-blue text-white" : "text-jt-muted hover:text-jt-text",
                )}
              >
                {rotulo}
              </button>
            ))}
          </div>

          {membro ? (
            escolhido ? (
              <div className="flex items-center gap-3 rounded-xl border border-jt-line p-3">
                <AvatarIniciais texto={iniciais(escolhido.nome)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-jt-text">{escolhido.nome}</p>
                  <p className="truncate text-xs text-jt-muted">{escolhido.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEscolhido(null)}
                  className="text-xs text-jt-muted underline-offset-2 hover:text-jt-text hover:underline"
                >
                  Trocar
                </button>
              </div>
            ) : (
              <Field label="Buscar membro" dica="Digite pelo menos 2 letras do nome.">
                <TextInput value={termo} onValueChange={setTermo} placeholder="Nome do membro" />
                {termo.trim().length >= 2 ? (
                  <ul className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-jt-line">
                    {busca.isLoading ? (
                      <li className="px-3 py-2 text-xs text-jt-muted">Buscando…</li>
                    ) : (busca.data ?? []).length === 0 ? (
                      <li className="px-3 py-2 text-xs text-jt-muted">
                        {busca.error ? erroDoCheckin(busca.error) : "Nenhum membro com esse nome."}
                      </li>
                    ) : (
                      (busca.data ?? []).map((m) => (
                        <li key={m.id}>
                          <button
                            type="button"
                            onClick={() => setEscolhido({ id: m.id, nome: m.nome, email: m.email })}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-jt-panel-2"
                          >
                            <AvatarIniciais texto={iniciais(m.nome)} tamanho="sm" />
                            <span className="min-w-0 flex-1 truncate text-jt-text">{m.nome}</span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                ) : null}
              </Field>
            )
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome" obrigatorio>
                <TextInput value={nome} onValueChange={setNome} placeholder="Nome completo" />
              </Field>
              <Field label="E-mail ou telefone" dica="Opcional, para contato depois.">
                <TextInput value={email} onValueChange={setEmail} placeholder="Opcional" />
              </Field>
            </div>
          )}

          <Field label="Motivo" obrigatorio>
            <SelectCampo
              opcoes={MOTIVOS_ENTRADA_NA_HORA.map((m) => ({ valor: m, rotulo: m }))}
              valor={motivo}
              onValueChange={setMotivo}
              placeholder="Por que entrou sem inscrição?"
            />
          </Field>
          {motivo ? (
            <Field
              label={motivo === "Outro" ? "Descreva o motivo" : "Observação"}
              {...(motivo === "Outro" ? { obrigatorio: true } : { dica: "Opcional." })}
            >
              <TextInput
                value={detalhe}
                onValueChange={setDetalhe}
                placeholder="Ex.: veio com a família"
              />
            </Field>
          ) : null}

          {pago ? (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Evento com taxa de {taxaFormatada(evento.taxa)}. A entrada fica com o PIX pendente e
              vai para a fila do aprovador conferir o pagamento.
            </p>
          ) : null}

          {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}
        </div>

        <DialogFooter>
          <PillButton variante="ghost" onClick={onFechar}>
            Cancelar
          </PillButton>
          <PillButton disabled={registrar.isPending} onClick={() => registrar.mutate()}>
            {registrar.isPending ? "Registrando…" : "Registrar entrada"}
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
