import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { HeartHandshake, MessageCircle, Phone, PhoneCall, Undo2, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";

import { Field, PillButton, TextInput } from "@/components/cadastro/ui";
import { BadgeNivel } from "@/components/crm/analytics";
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
import { Textarea } from "@/components/ui/textarea";
import { useAcesso } from "@/hooks/use-acesso";
import { useAnalytics } from "@/hooks/use-analytics";
import {
  CANAIS_CONTATO,
  carregarContatos,
  contatadoHaPouco,
  erroAnalytics,
  erroCuidado,
  linkWhatsApp,
  listaDeCuidado,
  MOTIVOS_CUIDADO,
  ORDEM_MOTIVOS,
  registrarContato,
  REGRAS_CUIDADO,
  retornoDepoisDoContato,
  rotuloAniversario,
  type CanalContato,
  type ContatoCuidado,
  type ItemCuidado,
  type MotivoCuidado,
} from "@/lib/analytics";
import { CHAVE_ALERTAS, rotuloAlerta, rotuloOrigem, useAlertas } from "@/lib/alertas";
import { iniciais, iso } from "@/lib/ebd";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { usePreferencia } from "@/lib/preferencias";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/analytics/cuidado")({
  head: () => ({
    meta: [
      { title: "Cuidado pastoral — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Quem precisa de um contato da liderança agora." },
      { property: "og:title", content: "Cuidado pastoral — AD CRM" },
      { property: "og:description", content: "Quem precisa de um contato da liderança agora." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AnalyticsCuidado,
});

/** A lista olha os últimos 3 meses (e os 3 anteriores, para ver quem caiu). */
const PERIODO_CUIDADO = 3;
/** Contatos mostrados na aba "Contatados" e usados no indicador de retorno. */
const DIAS_HISTORICO = 90;

type Aba = "contatar" | "contatados";

const ROTULO_CANAL = Object.fromEntries(CANAIS_CONTATO.map((c) => [c.valor, c.rotulo])) as Record<
  string,
  string
>;

function AnalyticsCuidado() {
  const queryClient = useQueryClient();
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "analytics" }, acesso);
  const consulta = useAnalytics(PERIODO_CUIDADO, pode);

  const desdeHistorico = useMemo(() => {
    const d = new Date();
    return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - DIAS_HISTORICO));
  }, []);
  const contatos = useQuery({
    queryKey: ["cuidado-contatos", desdeHistorico],
    enabled: pode,
    staleTime: 60 * 1000,
    queryFn: () => carregarContatos(desdeHistorico),
  });

  const [aba, setAba] = usePreferencia<Aba>("analytics-cuidado", "aba", "contatar", [
    "contatar",
    "contatados",
  ]);
  const [congregacao, setCongregacao] = usePreferencia<string>(
    "analytics-cuidado",
    "congregacao",
    "",
  );
  const [motivo, setMotivo] = usePreferencia<MotivoCuidado | "">(
    "analytics-cuidado",
    "motivo",
    "",
    ["", ...ORDEM_MOTIVOS],
  );
  const [registrando, setRegistrando] = useState<ItemCuidado | null>(null);
  const alertas = useAlertas(pode);

  const calculos = useMemo(() => {
    const d = consulta.data;
    if (!d) return null;
    const lista = contatos.data ?? [];
    const itens = listaDeCuidado(
      d,
      d.perfis,
      d.perfisAnteriores,
      lista,
      new Date(),
      alertas.data?.alertas ?? [],
    );
    const todasParticipacoes = [...d.anterior.participacoes, ...d.participacoes];
    const porId = new Map(d.perfis.map((p) => [p.membro.id, p]));
    const contatados = lista.map((c) => ({
      contato: c,
      perfil: porId.get(c.cadastro_id) ?? null,
      retorno: retornoDepoisDoContato(c, todasParticipacoes),
    }));
    // Retorno conta uma vez por pessoa: o contato mais recente de cada uma.
    const ultimoPorPessoa = new Map<string, (typeof contatados)[number]>();
    for (const c of contatados) {
      if (!ultimoPorPessoa.has(c.contato.cadastro_id))
        ultimoPorPessoa.set(c.contato.cadastro_id, c);
    }
    const pessoasContatadas = [...ultimoPorPessoa.values()];
    return {
      itens,
      contatados,
      pessoasContatadas: pessoasContatadas.length,
      voltaram: pessoasContatadas.filter((c) => c.retorno).length,
      congregacoes: [...new Set(d.perfis.map((p) => p.membro.congregacao))].sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
      ),
    };
  }, [consulta.data, contatos.data, alertas.data]);

  const paraContatar = useMemo(
    () =>
      (calculos?.itens ?? []).filter(
        (i) =>
          !contatadoHaPouco(i) &&
          (!congregacao || i.perfil.membro.congregacao === congregacao) &&
          (!motivo || i.motivos.includes(motivo)),
      ),
    [calculos, congregacao, motivo],
  );

  const contatadosFiltrados = useMemo(
    () =>
      (calculos?.contatados ?? []).filter(
        (c) => !congregacao || c.perfil?.membro.congregacao === congregacao,
      ),
    [calculos, congregacao],
  );

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Cuidado pastoral" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Cuidado pastoral" />
        <SemPermissao mensagem="Sua conta não tem a permissão “Ver acompanhamento”. Peça a um administrador em Configurações › Usuários." />
      </>
    );
  }

  const carregando = consulta.isLoading || contatos.isLoading;
  const c = calculos;
  const taxaRetorno =
    c && c.pessoasContatadas ? Math.round((c.voltaram / c.pessoasContatadas) * 100) : null;

  return (
    <>
      <PageHeader
        titulo="Cuidado pastoral"
        descricao="Quem precisa de um contato da liderança agora. Depois do contato, a pessoa sai da lista por 14 dias e você acompanha se ela voltou."
      />

      {consulta.error ? (
        <p className="mb-4 rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-coral">
          {erroAnalytics(consulta.error) ?? mensagemErro(consulta.error)}
        </p>
      ) : null}
      {contatos.error ? (
        <p className="mb-4 rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-coral">
          {erroCuidado(contatos.error) ?? mensagemErro(contatos.error)}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icone={HeartHandshake}
          rotulo="Para contatar"
          valor={
            carregando || !c ? "—" : String(c.itens.filter((i) => !contatadoHaPouco(i)).length)
          }
          rodape="Faltas seguidas, em queda, novos sem participar, aniversariantes e afastados"
        />
        <StatCard
          icone={PhoneCall}
          rotulo={`Contatados em ${DIAS_HISTORICO} dias`}
          valor={carregando || !c ? "—" : String(c.pessoasContatadas)}
          rodape={
            carregando || !c
              ? " "
              : `${c.contatados.length} contato${c.contatados.length === 1 ? "" : "s"} registrado${c.contatados.length === 1 ? "" : "s"}`
          }
        />
        <StatCard
          icone={Undo2}
          rotulo="Voltaram depois do contato"
          valor={carregando || taxaRetorno == null ? "—" : `${taxaRetorno}%`}
          rodape={
            carregando || !c
              ? " "
              : c.pessoasContatadas
                ? `${c.voltaram} de ${c.pessoasContatadas} pessoas tiveram presença depois do contato`
                : "Registre os contatos para acompanhar quem volta"
          }
        />
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-jt-line bg-jt-panel">
        <div className="flex flex-wrap items-center gap-2 border-b border-jt-line p-3">
          <div
            role="tablist"
            aria-label="Listas de cuidado"
            className="inline-flex rounded-full border border-jt-line bg-jt-panel-2 p-1"
          >
            {(
              [
                ["contatar", `Para contatar${c ? ` (${paraContatar.length})` : ""}`],
                ["contatados", `Contatados${c ? ` (${contatadosFiltrados.length})` : ""}`],
              ] as const
            ).map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                role="tab"
                aria-selected={aba === valor}
                onClick={() => setAba(valor)}
                className={cn(
                  "min-h-8 rounded-full px-4 text-xs font-medium transition",
                  aba === valor ? "bg-jt-blue text-white" : "text-jt-muted hover:text-jt-text",
                )}
              >
                {rotulo}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {aba === "contatar" ? (
              <SelectCampo
                className="w-48"
                opcoes={[
                  { valor: "", rotulo: "Todos os motivos" },
                  ...ORDEM_MOTIVOS.map((m) => ({ valor: m, rotulo: MOTIVOS_CUIDADO[m].rotulo })),
                ]}
                valor={motivo}
                onValueChange={(v) => setMotivo(v as MotivoCuidado | "")}
              />
            ) : null}
            <SelectCampo
              className="w-52"
              opcoes={[
                { valor: "", rotulo: "Todas as congregações" },
                ...(c?.congregacoes ?? []).map((g) => ({ valor: g, rotulo: g })),
              ]}
              valor={congregacao}
              onValueChange={setCongregacao}
            />
          </div>
        </div>

        {carregando || !c ? (
          <div className="p-5">
            <VazioBloco>Carregando…</VazioBloco>
          </div>
        ) : aba === "contatar" ? (
          paraContatar.length === 0 ? (
            <div className="p-5">
              <VazioBloco>
                Ninguém para contatar com esses filtros. Quem recebeu contato há menos de{" "}
                {REGRAS_CUIDADO.diasSemRepetir} dias está na aba Contatados.
              </VazioBloco>
            </div>
          ) : (
            <ul className="divide-y divide-jt-line">
              {paraContatar.map((item) => (
                <LinhaContatar
                  key={item.perfil.membro.id}
                  item={item}
                  onRegistrar={() => setRegistrando(item)}
                />
              ))}
            </ul>
          )
        ) : contatadosFiltrados.length === 0 ? (
          <div className="p-5">
            <VazioBloco>
              Nenhum contato registrado nos últimos {DIAS_HISTORICO} dias. Use “Registrar contato”
              na aba Para contatar depois de falar com a pessoa.
            </VazioBloco>
          </div>
        ) : (
          <ul className="divide-y divide-jt-line">
            {contatadosFiltrados.map((x) => (
              <LinhaContatado
                key={x.contato.id}
                contato={x.contato}
                nome={x.perfil?.membro.nome ?? "Membro removido"}
                congregacao={x.perfil?.membro.congregacao ?? ""}
                retorno={x.retorno}
              />
            ))}
          </ul>
        )}
      </div>

      <p className="mt-3 text-xs text-jt-muted">
        A lista considera os últimos {PERIODO_CUIDADO} meses. {MOTIVOS_CUIDADO.queda.descricao};{" "}
        {MOTIVOS_CUIDADO.novo.descricao.toLowerCase()}.
      </p>

      <RegistrarContatoDialog
        item={registrando}
        onFechar={() => setRegistrando(null)}
        onRegistrado={() => {
          setRegistrando(null);
          void queryClient.invalidateQueries({ queryKey: ["cuidado-contatos"] });
          void queryClient.invalidateQueries({ queryKey: CHAVE_ALERTAS });
        }}
      />
    </>
  );
}

function detalheDoItem(item: ItemCuidado): string {
  const partes: string[] = [];
  const p = item.perfil;
  for (const a of item.alertas) {
    partes.push(`${rotuloAlerta(a)} em ${rotuloOrigem(a)}`);
  }
  if (item.motivos.includes("novo")) {
    partes.push(`Cadastrado em ${dataParaBR(p.membro.data_cadastro)}`);
  } else {
    partes.push(p.ultima ? `Última presença ${dataParaBR(p.ultima)}` : "Sem presença no período");
  }
  if (item.motivos.includes("aniversario") && item.aniversarioEm != null) {
    partes.push(rotuloAniversario(item.aniversarioEm));
  }
  if (item.ultimoContato) {
    partes.push(`Último contato ${dataParaBR(item.ultimoContato.created_at)}`);
  }
  return partes.join(" · ");
}

function LinhaContatar({ item, onRegistrar }: { item: ItemCuidado; onRegistrar: () => void }) {
  const m = item.perfil.membro;
  const whatsapp = linkWhatsApp(m.telefone);
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Link
        to="/analytics/pessoas/$cadastroId"
        params={{ cadastroId: m.id }}
        className="group flex min-w-0 flex-1 basis-64 items-center gap-3"
      >
        <AvatarIniciais texto={iniciais(m.nome)} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-jt-text group-hover:text-jt-gold">
            {m.nome}
          </p>
          <p className="num truncate text-xs text-jt-muted">
            {m.congregacao} · {detalheDoItem(item)}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {item.motivos.map((mo) => (
              <Badge
                key={mo}
                title={MOTIVOS_CUIDADO[mo].descricao}
                className="border-transparent bg-jt-panel-2 font-normal text-jt-text"
              >
                {MOTIVOS_CUIDADO[mo].rotulo}
              </Badge>
            ))}
            <BadgeNivel nivel={item.perfil.nivel} />
          </div>
        </div>
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        {whatsapp ? (
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            aria-label={`Abrir conversa no WhatsApp com ${m.nome}`}
            className="grid h-9 w-9 place-items-center rounded-full border border-jt-line text-jt-text hover:bg-jt-panel-2"
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
          </a>
        ) : null}
        {m.telefone ? (
          <a
            href={`tel:${m.telefone}`}
            aria-label={`Ligar para ${m.nome}`}
            className="grid h-9 w-9 place-items-center rounded-full border border-jt-line text-jt-text hover:bg-jt-panel-2"
          >
            <Phone className="h-4 w-4" aria-hidden />
          </a>
        ) : null}
        <PillButton
          variante="outline"
          className="h-9 rounded-full px-4 text-[13px]"
          onClick={onRegistrar}
        >
          <UserCheck className="h-4 w-4" aria-hidden /> Registrar contato
        </PillButton>
      </div>
    </li>
  );
}

function LinhaContatado({
  contato,
  nome,
  congregacao,
  retorno,
}: {
  contato: ContatoCuidado;
  nome: string;
  congregacao: string;
  retorno: string | null;
}) {
  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3">
      <AvatarIniciais texto={iniciais(nome)} />
      <div className="min-w-0 flex-1 basis-64">
        <Link
          to="/analytics/pessoas/$cadastroId"
          params={{ cadastroId: contato.cadastro_id }}
          className="truncate text-sm font-medium text-jt-text hover:text-jt-gold"
        >
          {nome}
        </Link>
        <p className="num text-xs text-jt-muted">
          {[
            congregacao,
            `${ROTULO_CANAL[contato.canal] ?? contato.canal} em ${dataParaBR(contato.created_at)}`,
            contato.contatado_por_nome ? `por ${contato.contatado_por_nome}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="mt-1 text-xs text-jt-text">Motivo: {contato.motivo}</p>
        {contato.observacao ? (
          <p className="mt-0.5 whitespace-pre-line text-xs text-jt-muted">{contato.observacao}</p>
        ) : null}
      </div>
      <Badge
        className={cn(
          "shrink-0 border-transparent font-normal",
          retorno
            ? "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300"
            : "bg-jt-panel-2 text-jt-muted",
        )}
      >
        {retorno ? `Voltou em ${dataParaBR(retorno)}` : "Sem presença depois do contato"}
      </Badge>
    </li>
  );
}

function RegistrarContatoDialog({
  item,
  onFechar,
  onRegistrado,
}: {
  item: ItemCuidado | null;
  onFechar: () => void;
  onRegistrado: () => void;
}) {
  const [canal, setCanal] = useState<CanalContato>("whatsapp");
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState("");
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);

  // Ao abrir para outra pessoa, começa limpo com o motivo principal já preenchido.
  const chave = item?.perfil.membro.id ?? null;
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setCanal("whatsapp");
    setMotivo(item ? item.motivos.map((m) => MOTIVOS_CUIDADO[m].rotulo).join(", ") : "");
    setObservacao("");
    setErro("");
  }

  const registrar = useMutation({
    mutationFn: async () => {
      if (!item) return;
      if (!motivo.trim()) throw { code: "22023", message: "Informe o motivo do contato." };
      await registrarContato({
        cadastroId: item.perfil.membro.id,
        motivo: motivo.trim(),
        canal,
        observacao: observacao.trim(),
      });
    },
    onSuccess: onRegistrado,
    onError: (e) => {
      const err = e as { code?: string; message?: string };
      setErro(
        erroCuidado(e) ?? (err.code === "22023" && err.message ? err.message : mensagemErro(e)),
      );
    },
  });

  return (
    <Dialog open={item != null} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <UserCheck className="h-5 w-5 text-jt-gold" aria-hidden /> Registrar contato
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            {item ? `${item.perfil.membro.nome}. ` : ""}O contato também fica como anotação na ficha
            do membro, e a pessoa sai da lista por {REGRAS_CUIDADO.diasSemRepetir} dias.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Como foi o contato" obrigatorio>
            <div className="flex flex-wrap gap-2">
              {CANAIS_CONTATO.map((c) => (
                <button
                  key={c.valor}
                  type="button"
                  aria-pressed={canal === c.valor}
                  onClick={() => setCanal(c.valor)}
                  className={cn(
                    "min-h-8 rounded-full border px-4 text-xs font-medium transition",
                    canal === c.valor
                      ? "border-jt-blue bg-jt-blue text-white"
                      : "border-jt-line text-jt-muted hover:text-jt-text",
                  )}
                >
                  {c.rotulo}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Motivo" obrigatorio>
            <TextInput value={motivo} onValueChange={setMotivo} placeholder="Por que procurou" />
          </Field>
          <Field
            label="Como foi a conversa"
            dica="Opcional. Fica na ficha do membro, visível só para quem tem a permissão Ver anotações pastorais."
          >
            <Textarea
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              rows={4}
              placeholder="Ex.: está trabalhando aos sábados; combinamos de ele vir ao culto de domingo."
              className="border-jt-line bg-jt-panel text-sm text-jt-text placeholder:text-jt-muted focus-visible:ring-jt-gold"
            />
          </Field>
          {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}
        </div>

        <DialogFooter>
          <PillButton variante="ghost" onClick={onFechar}>
            Cancelar
          </PillButton>
          <PillButton disabled={registrar.isPending} onClick={() => registrar.mutate()}>
            {registrar.isPending ? "Registrando…" : "Registrar contato"}
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
