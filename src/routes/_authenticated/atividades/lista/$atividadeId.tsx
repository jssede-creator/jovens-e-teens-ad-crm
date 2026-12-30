import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import {
  ArrowLeft,
  BellRing,
  Check,
  ClipboardCheck,
  Clock,
  MapPin,
  Pencil,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
import { AtividadeDialog } from "@/components/crm/atividade-form";
import { SelectCampo } from "@/components/crm/campos";
import { EscalasAtividade } from "@/components/crm/escalas-atividade";
import { AvatarIniciais, Bloco, PageHeader, VazioBloco } from "@/components/crm/pagina";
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
import { supabase } from "@/integrations/supabase/client";
import { CHAVE_ALERTAS, useAlertas, type AlertaAusencia } from "@/lib/alertas";
import {
  atividadesAusentes,
  AVISO_MIGRACAO_ATIVIDADES,
  carregarAtividades,
  carregarChamadas,
  CHAVE_ATIVIDADES,
  encontrosEntre,
  horarioDe,
  salvarChamada,
  ultimoEncontro,
  type AtividadeCompleta,
  type Pessoa,
  type PresencaAtividade,
} from "@/lib/atividades";
import { registrarAuditoria } from "@/lib/auditoria";
import { iniciais, iso } from "@/lib/ebd";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/atividades/lista/$atividadeId")({
  head: () => ({
    meta: [
      { title: "Atividade fixa — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Integrantes, chamada e frequência da atividade." },
      { property: "og:title", content: "Atividade fixa — AD CRM" },
      { property: "og:description", content: "Integrantes, chamada e frequência da atividade." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AtividadeDetalhe,
});

function AtividadeDetalhe() {
  const { atividadeId } = useParams({ from: "/_authenticated/atividades/lista/$atividadeId" });
  const queryClient = useQueryClient();
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const podeGerenciar = podeVer({ tipo: "modulo", modulo: "atividades_gerenciar" }, acesso);

  const consulta = useQuery({
    queryKey: CHAVE_ATIVIDADES,
    enabled: !carregandoAcesso,
    queryFn: carregarAtividades,
  });
  const chamadas = useQuery({
    queryKey: ["atividade-chamadas", atividadeId],
    enabled: !carregandoAcesso,
    queryFn: () => carregarChamadas(atividadeId),
  });
  const meuCadastro = useQuery({
    queryKey: ["meu-cadastro-id"],
    queryFn: async () => {
      const sessao = (await supabase.auth.getSession()).data.session;
      if (!sessao) return null;
      const { data } = await supabase
        .from("cadastros")
        .select("id")
        .eq("user_id", sessao.user.id)
        .maybeSingle();
      return data?.id ?? null;
    },
  });
  const alertas = useAlertas(!carregandoAcesso);

  const [editando, setEditando] = useState(false);
  const [chamadaData, setChamadaData] = useState<string | null>(null);
  const [incluir, setIncluir] = useState<"integrante" | "responsavel" | null>(null);
  const [erro, setErro] = useState("");

  const atividade = consulta.data?.atividades.find((a) => a.id === atividadeId) ?? null;
  const ehResponsavel = Boolean(
    meuCadastro.data && atividade?.responsaveis.some((r) => r.cadastroId === meuCadastro.data),
  );
  const podeChamada = podeGerenciar || ehResponsavel;

  const alertaDe = useMemo(() => {
    const mapa = new Map<string, AlertaAusencia>();
    for (const a of alertas.data?.alertas ?? []) {
      if (a.status === "aberto" && a.origem === "atividade" && a.referencia_id === atividadeId) {
        mapa.set(a.cadastro_id, a);
      }
    }
    return mapa;
  }, [alertas.data, atividadeId]);

  const presencas = useMemo(() => chamadas.data?.presencas ?? [], [chamadas.data]);
  const frequencia = useMemo(() => {
    const mapa = new Map<string, { presencas: number; total: number }>();
    for (const p of presencas) {
      const atual = mapa.get(p.cadastro_id) ?? { presencas: 0, total: 0 };
      atual.total += 1;
      if (p.presente) atual.presencas += 1;
      mapa.set(p.cadastro_id, atual);
    }
    return mapa;
  }, [presencas]);

  const atualizar = async () => {
    await queryClient.invalidateQueries({ queryKey: CHAVE_ATIVIDADES });
    await queryClient.invalidateQueries({ queryKey: ["atividade-chamadas", atividadeId] });
    await queryClient.invalidateQueries({ queryKey: CHAVE_ALERTAS });
  };

  const remover = useMutation({
    mutationFn: async ({
      pessoa,
      papel,
    }: {
      pessoa: Pessoa;
      papel: "integrante" | "responsavel";
    }) => {
      const tabela = papel === "responsavel" ? "atividade_responsaveis" : "atividade_integrantes";
      const { error } = await supabase
        .from(tabela)
        .delete()
        .eq("atividade_id", atividadeId)
        .eq("cadastro_id", pessoa.cadastroId);
      if (error) throw error;
      await registrarAuditoria({
        acao: papel === "responsavel" ? "removeu responsável" : "removeu integrante",
        entidade: "atividade",
        entidadeId: atividadeId,
        detalhe: pessoa.nome,
      });
    },
    onSuccess: async () => {
      setErro("");
      await atualizar();
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  if (carregandoAcesso || consulta.isLoading) {
    return (
      <>
        <PageHeader titulo="Atividade" />
        <Carregando />
      </>
    );
  }

  if (consulta.error && atividadesAusentes(consulta.error)) {
    return (
      <>
        <PageHeader titulo="Atividade" />
        <p className="rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-muted">
          {AVISO_MIGRACAO_ATIVIDADES}
        </p>
      </>
    );
  }

  if (!atividade) {
    return (
      <>
        <PageHeader titulo="Atividade" />
        <SemPermissao mensagem="Esta atividade não existe mais ou sua conta não tem acesso a ela." />
      </>
    );
  }

  const encontros = chamadas.data?.encontros ?? [];
  const presencasPorEncontro = new Map<string, PresencaAtividade[]>();
  for (const p of presencas) {
    presencasPorEncontro.set(p.encontro_id, [
      ...(presencasPorEncontro.get(p.encontro_id) ?? []),
      p,
    ]);
  }

  return (
    <>
      <Link
        to="/atividades/lista"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-jt-muted transition hover:text-jt-text"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Atividades
      </Link>

      <PageHeader
        titulo={atividade.nome}
        contagem={
          !atividade.ativa ? (
            <Badge className="border-transparent bg-jt-panel-2 font-normal text-jt-muted">
              Pausada
            </Badge>
          ) : null
        }
        descricao={`${atividade.tipo} · ${atividade.congregacao}`}
        acoes={
          <>
            {podeGerenciar ? (
              <PillButton
                variante="outline"
                className="h-9 rounded-full px-4 text-[13px]"
                onClick={() => setEditando(true)}
              >
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </PillButton>
            ) : null}
            {podeChamada ? (
              <PillButton
                className="h-9 rounded-full px-4 text-[13px]"
                onClick={() => setChamadaData(ultimoEncontro(atividade.dia_semana))}
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden /> Fazer chamada
              </PillButton>
            ) : null}
          </>
        }
      />

      <div className="num -mt-2 mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-jt-muted">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-4 w-4" aria-hidden /> {horarioDe(atividade)}
        </span>
        {atividade.local ? (
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-4 w-4" aria-hidden /> {atividade.local}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5">
          <BellRing className="h-4 w-4" aria-hidden /> Alerta após {atividade.limite} faltas
          seguidas
        </span>
      </div>
      {atividade.descricao ? (
        <p className="mb-4 whitespace-pre-line text-sm text-jt-text">{atividade.descricao}</p>
      ) : null}

      {erro ? <p className="mb-3 text-xs text-jt-coral">{erro}</p> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Bloco
          titulo="Responsáveis"
          descricao="Recebem os alertas e fazem a chamada; a presença deles também conta"
          acao={
            podeGerenciar ? (
              <button
                type="button"
                onClick={() => setIncluir("responsavel")}
                className="text-xs font-medium text-jt-gold hover:underline"
              >
                Adicionar
              </button>
            ) : null
          }
        >
          <ListaPessoas
            pessoas={atividade.responsaveis}
            vazio="Nenhum responsável. Sem responsável, só a liderança recebe os alertas."
            podeRemover={podeGerenciar}
            onRemover={(p) => remover.mutate({ pessoa: p, papel: "responsavel" })}
            frequencia={frequencia}
            alertaDe={alertaDe}
          />
        </Bloco>

        <Bloco
          titulo="Integrantes"
          descricao="Quem se espera em cada encontro"
          className="lg:col-span-2"
          acao={
            podeChamada ? (
              <button
                type="button"
                onClick={() => setIncluir("integrante")}
                className="inline-flex items-center gap-1 text-xs font-medium text-jt-gold hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden /> Incluir
              </button>
            ) : null
          }
        >
          <ListaPessoas
            pessoas={atividade.integrantes}
            vazio="Nenhum integrante ainda. Inclua quem participa desta atividade para fazer a chamada."
            podeRemover={podeChamada}
            onRemover={(p) => remover.mutate({ pessoa: p, papel: "integrante" })}
            frequencia={frequencia}
            alertaDe={alertaDe}
          />
        </Bloco>
      </div>

      <div className="mt-4">
        <EscalasAtividade atividade={atividade} podeMontar={podeChamada} />
      </div>

      <div className="mt-4">
        <Bloco titulo="Encontros" descricao="Chamadas já feitas, da mais recente para trás">
          {chamadas.isLoading ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : encontros.length === 0 ? (
            <VazioBloco>Nenhuma chamada feita ainda.</VazioBloco>
          ) : (
            <ul className="divide-y divide-jt-line">
              {encontros.slice(0, 20).map((e) => {
                const lista = presencasPorEncontro.get(e.id) ?? [];
                const presentes = lista.filter((p) => p.presente).length;
                return (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <span className="num w-24 text-sm font-medium text-jt-text">
                      {dataParaBR(e.data)}
                    </span>
                    <span className="num text-sm text-jt-muted">
                      {presentes} de {lista.length} presentes
                    </span>
                    {e.observacao ? (
                      <span className="min-w-0 flex-1 truncate text-xs text-jt-muted">
                        {e.observacao}
                      </span>
                    ) : (
                      <span className="flex-1" />
                    )}
                    {podeChamada ? (
                      <button
                        type="button"
                        onClick={() => setChamadaData(e.data)}
                        className="text-xs font-medium text-jt-gold hover:underline"
                      >
                        Corrigir
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Bloco>
      </div>

      {podeGerenciar && consulta.data ? (
        <AtividadeDialog
          aberto={editando}
          onFechar={() => setEditando(false)}
          editando={atividade}
          tipos={consulta.data.tipos}
          congregacoes={consulta.data.congregacoes}
        />
      ) : null}

      <ChamadaDialog
        data={chamadaData}
        onFechar={() => setChamadaData(null)}
        atividade={atividade}
        encontros={encontros}
        presencas={presencas}
        onSalvo={async () => {
          setChamadaData(null);
          await atualizar();
        }}
      />

      <IncluirDialog
        papel={incluir}
        onFechar={() => setIncluir(null)}
        atividade={atividade}
        onIncluido={atualizar}
      />
    </>
  );
}

function ListaPessoas({
  pessoas,
  vazio,
  podeRemover,
  onRemover,
  frequencia,
  alertaDe,
}: {
  pessoas: Pessoa[];
  vazio: string;
  podeRemover: boolean;
  onRemover: (p: Pessoa) => void;
  frequencia: Map<string, { presencas: number; total: number }>;
  alertaDe: Map<string, AlertaAusencia>;
}) {
  if (pessoas.length === 0) return <VazioBloco>{vazio}</VazioBloco>;
  return (
    <ul className="divide-y divide-jt-line">
      {pessoas.map((p) => {
        const f = frequencia.get(p.cadastroId);
        const pct = f && f.total ? Math.round((f.presencas / f.total) * 100) : null;
        const alerta = alertaDe.get(p.cadastroId);
        return (
          <li key={p.cadastroId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <AvatarIniciais texto={iniciais(p.nome)} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-jt-text">{p.nome}</p>
              <p className="num text-xs text-jt-muted">
                {pct == null
                  ? "Sem chamada ainda"
                  : `${f!.presencas} de ${f!.total} encontros (${pct}%)`}
              </p>
              {alerta ? (
                <p className="num text-xs text-jt-coral">{alerta.faltas} faltas seguidas</p>
              ) : null}
            </div>
            {podeRemover ? (
              <button
                type="button"
                aria-label={`Remover ${p.nome}`}
                onClick={() => onRemover(p)}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-jt-muted hover:bg-red-50 hover:text-jt-coral dark:hover:bg-red-950/50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function ChamadaDialog({
  data,
  onFechar,
  atividade,
  encontros,
  presencas,
  onSalvo,
}: {
  data: string | null;
  onFechar: () => void;
  atividade: AtividadeCompleta;
  encontros: { id: string; data: string; observacao: string | null }[];
  presencas: PresencaAtividade[];
  onSalvo: () => void;
}) {
  const [dia, setDia] = useState("");
  const [marcacoes, setMarcacoes] = useState<Record<string, boolean>>({});
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState("");
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);

  // Integrantes que também são responsáveis aparecem só como responsáveis.
  const responsaveis = atividade.responsaveis;
  const idsResp = new Set(responsaveis.map((r) => r.cadastroId));
  const integrantes = atividade.integrantes.filter((i) => !idsResp.has(i.cadastroId));
  const pessoas = [...responsaveis, ...integrantes];

  const carregarDia = (d: string) => {
    setDia(d);
    const encontro = encontros.find((e) => e.data === d);
    const jaFeita = presencas.filter((p) => p.data === d);
    setMarcacoes(
      Object.fromEntries(
        pessoas.map((p) => [
          p.cadastroId,
          jaFeita.find((x) => x.cadastro_id === p.cadastroId)?.presente ?? true,
        ]),
      ),
    );
    setObservacao(encontro?.observacao ?? "");
  };

  if (data !== chaveAtual) {
    setChaveAtual(data);
    setErro("");
    if (data) carregarDia(data);
  }

  // Últimos 8 encontros pela agenda, mais os dias que já têm chamada.
  const hoje = iso(new Date());
  const inicio = iso(new Date(Date.now() - 56 * 86_400_000));
  const datas = [
    ...new Set([
      ...encontrosEntre(atividade.dia_semana, inicio, hoje),
      ...encontros.map((e) => e.data),
    ]),
  ]
    .filter((d) => d <= hoje)
    .sort()
    .reverse();
  if (dia && !datas.includes(dia)) datas.unshift(dia);

  const salvar = useMutation({
    mutationFn: () =>
      salvarChamada({
        atividadeId: atividade.id,
        data: dia,
        presencas: Object.fromEntries(
          pessoas.map((p) => [p.cadastroId, marcacoes[p.cadastroId] ?? true]),
        ),
        observacao,
      }),
    onSuccess: onSalvo,
    onError: (e) => setErro(mensagemErro(e)),
  });

  const presentes = pessoas.filter((p) => marcacoes[p.cadastroId] ?? true).length;

  const linha = (p: Pessoa) => {
    const presente = marcacoes[p.cadastroId] ?? true;
    return (
      <li
        key={p.cadastroId}
        className="flex items-center gap-3 rounded-xl border border-jt-line px-3 py-2"
      >
        <AvatarIniciais texto={iniciais(p.nome)} tamanho="sm" />
        <span className="min-w-0 flex-1 truncate text-sm text-jt-text">{p.nome}</span>
        <div className="inline-flex rounded-full border border-jt-line bg-jt-panel-2 p-0.5">
          <button
            type="button"
            aria-pressed={presente}
            onClick={() => setMarcacoes((m) => ({ ...m, [p.cadastroId]: true }))}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full px-3 text-xs font-medium transition",
              presente ? "bg-jt-success text-white" : "text-jt-muted",
            )}
          >
            <Check className="h-3.5 w-3.5" aria-hidden /> Presente
          </button>
          <button
            type="button"
            aria-pressed={!presente}
            onClick={() => setMarcacoes((m) => ({ ...m, [p.cadastroId]: false }))}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full px-3 text-xs font-medium transition",
              !presente ? "bg-jt-coral text-white" : "text-jt-muted",
            )}
          >
            <X className="h-3.5 w-3.5" aria-hidden /> Falta
          </button>
        </div>
      </li>
    );
  };

  return (
    <Dialog open={data != null} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="flex max-h-[85dvh] w-[calc(100%-2rem)] flex-col overflow-hidden border-jt-line bg-jt-panel text-jt-text sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <ClipboardCheck className="h-5 w-5 text-jt-gold" aria-hidden /> Chamada
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            {atividade.nome} · {horarioDe(atividade)}
          </DialogDescription>
        </DialogHeader>

        {pessoas.length === 0 ? (
          <p className="py-8 text-center text-sm text-jt-muted">
            Inclua os integrantes da atividade antes de fazer a chamada.
          </p>
        ) : (
          <>
            <div className="space-y-3">
              <SelectCampo
                opcoes={datas.map((d) => ({
                  valor: d,
                  rotulo: `${dataParaBR(d)}${encontros.some((e) => e.data === d) ? " (chamada feita)" : ""}`,
                }))}
                valor={dia}
                onValueChange={carregarDia}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-jt-muted">
                <span className="num">
                  {presentes} de {pessoas.length} presentes
                </span>
                <div className="flex gap-1.5">
                  {(
                    [
                      [true, "Todos presentes"],
                      [false, "Todos ausentes"],
                    ] as const
                  ).map(([valor, rotulo]) => (
                    <button
                      key={rotulo}
                      type="button"
                      onClick={() =>
                        setMarcacoes(Object.fromEntries(pessoas.map((p) => [p.cadastroId, valor])))
                      }
                      className="rounded-full border border-jt-line px-2.5 py-1 transition hover:bg-jt-panel-2 hover:text-jt-text"
                    >
                      {rotulo}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-1">
              {responsaveis.length > 0 ? (
                <section>
                  <p className="mb-1.5 text-xs font-medium text-jt-muted">Responsáveis</p>
                  <ul className="space-y-2">{responsaveis.map(linha)}</ul>
                </section>
              ) : null}
              {integrantes.length > 0 ? (
                <section>
                  <p className="mb-1.5 text-xs font-medium text-jt-muted">Integrantes</p>
                  <ul className="space-y-2">{integrantes.map(linha)}</ul>
                </section>
              ) : null}
              <Textarea
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                rows={2}
                aria-label="Observação do encontro"
                placeholder="Observação do encontro (opcional)"
                className="border-jt-line bg-jt-panel text-sm text-jt-text placeholder:text-jt-muted focus-visible:ring-jt-gold"
              />
            </div>
          </>
        )}

        {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}

        <DialogFooter>
          <PillButton variante="ghost" onClick={onFechar}>
            Cancelar
          </PillButton>
          <PillButton
            disabled={salvar.isPending || pessoas.length === 0 || !dia}
            onClick={() => salvar.mutate()}
          >
            {salvar.isPending ? "Salvando…" : "Salvar chamada"}
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IncluirDialog({
  papel,
  onFechar,
  atividade,
  onIncluido,
}: {
  papel: "integrante" | "responsavel" | null;
  onFechar: () => void;
  atividade: AtividadeCompleta;
  onIncluido: () => Promise<void>;
}) {
  const [termo, setTermo] = useState("");
  const [erro, setErro] = useState("");
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);
  if (papel !== chaveAtual) {
    setChaveAtual(papel);
    setTermo("");
    setErro("");
  }

  const jaEstao = new Set(
    (papel === "responsavel" ? atividade.responsaveis : atividade.integrantes).map(
      (p) => p.cadastroId,
    ),
  );

  const busca = useQuery({
    queryKey: ["atividade-buscar", atividade.id, termo.trim()],
    enabled: papel != null && termo.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("atividade_buscar_membros", {
        _atividade_id: atividade.id,
        _termo: termo.trim(),
      });
      if (error) throw error;
      return data ?? [];
    },
  });

  const incluir = useMutation({
    mutationFn: async (p: { id: string; nome: string }) => {
      const tabela = papel === "responsavel" ? "atividade_responsaveis" : "atividade_integrantes";
      const { error } = await supabase
        .from(tabela)
        .insert({ atividade_id: atividade.id, cadastro_id: p.id });
      if (error) throw error;
      await registrarAuditoria({
        acao: papel === "responsavel" ? "definiu responsável" : "incluiu integrante",
        entidade: "atividade",
        entidadeId: atividade.id,
        detalhe: p.nome,
      });
    },
    onSuccess: async () => {
      setErro("");
      await onIncluido();
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const resultados = (busca.data ?? []).filter((p) => !jaEstao.has(p.id));

  return (
    <Dialog open={papel != null} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <UserPlus className="h-5 w-5 text-jt-gold" aria-hidden />
            {papel === "responsavel" ? "Adicionar responsável" : "Incluir integrantes"}
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            {papel === "responsavel"
              ? "O responsável recebe os alertas de ausência desta atividade e pode fazer a chamada. Para ver o alerta no sino, ele precisa ter login no CRM ligado ao cadastro."
              : "Busque pelo nome e toque para incluir. Pode incluir várias pessoas seguidas."}
          </DialogDescription>
        </DialogHeader>

        <TextInput
          value={termo}
          onValueChange={setTermo}
          placeholder="Nome do membro (pelo menos 2 letras)"
          aria-label="Buscar membro"
        />
        {termo.trim().length >= 2 ? (
          <ul className="max-h-64 overflow-y-auto rounded-xl border border-jt-line">
            {busca.isLoading ? (
              <li className="px-3 py-2 text-xs text-jt-muted">Buscando…</li>
            ) : busca.error ? (
              <li className="px-3 py-2 text-xs text-jt-coral">{mensagemErro(busca.error)}</li>
            ) : resultados.length === 0 ? (
              <li className="px-3 py-2 text-xs text-jt-muted">Nenhum membro com esse nome.</li>
            ) : (
              resultados.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={incluir.isPending}
                    onClick={() => incluir.mutate(p)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-jt-panel-2"
                  >
                    <AvatarIniciais texto={iniciais(p.nome)} tamanho="sm" />
                    <span className="min-w-0 flex-1 truncate">{p.nome}</span>
                    <span className="shrink-0 text-xs text-jt-muted">{p.congregacao}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : null}
        {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}

        <DialogFooter>
          <PillButton variante="ghost" onClick={onFechar}>
            Concluir
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
