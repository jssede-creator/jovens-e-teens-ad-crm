import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Copy, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
import { SelectCampo } from "@/components/crm/campos";
import { AvatarIniciais, Bloco, VazioBloco } from "@/components/crm/pagina";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { encontrosEntre, type AtividadeCompleta } from "@/lib/atividades";
import { registrarAuditoria } from "@/lib/auditoria";
import { hojeISO, iniciais, iso } from "@/lib/ebd";
import {
  agruparPorFuncao,
  AVISO_MIGRACAO_ESCALAS,
  carregarEscalas,
  carregarFuncoes,
  CHAVE_ESCALAS,
  CHAVE_FUNCOES,
  STATUS_ESCALA,
  type Escala,
  type Escalado,
  type FuncaoEscala,
} from "@/lib/escalas";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { cn } from "@/lib/utils";

const SEMANAS_A_FRENTE = 6;

function diaDaSemana(data: string) {
  const [a, m, d] = data.split("-").map(Number);
  const texto = new Date(a!, m! - 1, d!).toLocaleDateString("pt-BR", { weekday: "short" });
  return texto.replace(".", "");
}

export function StatusEscalaChip({ status }: { status: Escalado["status"] }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
        STATUS_ESCALA[status].classe,
      )}
    >
      {STATUS_ESCALA[status].rotulo}
    </span>
  );
}

/** Bloco "Escalas" na página da atividade: próximas datas e quem está escalado. */
export function EscalasAtividade({
  atividade,
  podeMontar,
}: {
  atividade: AtividadeCompleta;
  podeMontar: boolean;
}) {
  const funcoes = useQuery({ queryKey: CHAVE_FUNCOES, queryFn: carregarFuncoes });
  const escalas = useQuery({
    queryKey: [...CHAVE_ESCALAS, "atividade", atividade.id],
    queryFn: () => carregarEscalas(atividade.id),
  });
  const [dataAberta, setDataAberta] = useState<string | null>(null);

  const datas = useMemo(() => {
    const hoje = hojeISO();
    const fim = new Date();
    fim.setDate(fim.getDate() + SEMANAS_A_FRENTE * 7);
    const previstas = atividade.ativa ? encontrosEntre(atividade.dia_semana, hoje, iso(fim)) : [];
    const comEscala = (escalas.data ?? []).map((e) => e.data);
    return [...new Set([...previstas, ...comEscala])].sort();
  }, [atividade.ativa, atividade.dia_semana, escalas.data]);

  if (funcoes.data === null || escalas.data === null) {
    return (
      <Bloco titulo="Escalas">
        <VazioBloco>{AVISO_MIGRACAO_ESCALAS}</VazioBloco>
      </Bloco>
    );
  }

  const porData = new Map((escalas.data ?? []).map((e) => [e.data, e]));
  const listaFuncoes = funcoes.data ?? [];

  return (
    <Bloco
      titulo="Escalas"
      descricao="Quem serve em cada encontro (recepção, louvor, músicos...). Cada pessoa confirma ou avisa que não pode."
    >
      {escalas.isLoading || funcoes.isLoading ? (
        <VazioBloco>Carregando…</VazioBloco>
      ) : datas.length === 0 ? (
        <VazioBloco>
          Nenhum encontro previsto: a atividade está pausada. Reative para montar escalas.
        </VazioBloco>
      ) : (
        <ul className="divide-y divide-jt-line">
          {datas.map((data) => {
            const escala = porData.get(data);
            const membros = escala?.membros ?? [];
            const recusas = membros.filter((m) => m.status === "recusado").length;
            const confirmados = membros.filter((m) => m.status === "confirmado").length;
            return (
              <li key={data} className="flex flex-wrap items-start gap-3 py-3">
                <div className="num w-20 shrink-0">
                  <p className="text-sm font-semibold text-jt-text">
                    {dataParaBR(data).slice(0, 5)}
                  </p>
                  <p className="text-xs capitalize text-jt-muted">{diaDaSemana(data)}</p>
                </div>
                <div className="min-w-0 flex-1">
                  {membros.length === 0 ? (
                    <p className="pt-0.5 text-sm text-jt-muted">Ninguém escalado ainda.</p>
                  ) : (
                    <>
                      <p className="num text-xs text-jt-muted">
                        {membros.length} escalado{membros.length === 1 ? "" : "s"} · {confirmados}{" "}
                        confirmado{confirmados === 1 ? "" : "s"}
                        {recusas > 0 ? (
                          <span className="font-medium text-jt-coral">
                            {" "}
                            · {recusas} não pode{recusas === 1 ? "" : "m"}
                          </span>
                        ) : null}
                      </p>
                      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        {agruparPorFuncao(membros, listaFuncoes).map((g) => (
                          <li key={g.funcaoId} className="text-sm">
                            <span className="text-jt-muted">{g.funcao}: </span>
                            {g.membros.map((m, i) => (
                              <span
                                key={m.id}
                                className={cn(
                                  "text-jt-text",
                                  m.status === "recusado" && "text-jt-coral line-through",
                                )}
                              >
                                {i > 0 ? ", " : ""}
                                {m.nome.split(" ")[0]}
                                {m.status === "confirmado" ? " ✓" : ""}
                              </span>
                            ))}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {escala?.observacao ? (
                    <p className="mt-1 text-xs text-jt-muted">{escala.observacao}</p>
                  ) : null}
                </div>
                {podeMontar ? (
                  <button
                    type="button"
                    onClick={() => setDataAberta(data)}
                    className="shrink-0 text-xs font-medium text-jt-gold hover:underline"
                  >
                    {membros.length === 0 ? "Montar escala" : "Editar"}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {podeMontar ? (
        <EscalaDialog
          atividade={atividade}
          data={dataAberta}
          escala={dataAberta ? (porData.get(dataAberta) ?? null) : null}
          funcoes={listaFuncoes}
          onFechar={() => setDataAberta(null)}
        />
      ) : null}
    </Bloco>
  );
}

function EscalaDialog({
  atividade,
  data,
  escala,
  funcoes,
  onFechar,
}: {
  atividade: AtividadeCompleta;
  data: string | null;
  escala: Escala | null;
  funcoes: FuncaoEscala[];
  onFechar: () => void;
}) {
  const queryClient = useQueryClient();
  const ativas = funcoes.filter((f) => f.ativo);
  const [funcaoId, setFuncaoId] = useState("");
  const [detalhe, setDetalhe] = useState("");
  const [termo, setTermo] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState("");
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);
  if (data !== chaveAtual) {
    setChaveAtual(data);
    setFuncaoId(ativas[0]?.id ?? "");
    setDetalhe("");
    setTermo("");
    setObservacao(escala?.observacao ?? "");
    setErro("");
  }

  const atualizar = () =>
    queryClient.invalidateQueries({ queryKey: [...CHAVE_ESCALAS, "atividade", atividade.id] });

  // Escala anterior a esta data, para copiar quando a nova estiver vazia.
  const anterior = useQuery({
    queryKey: [...CHAVE_ESCALAS, "anterior", atividade.id, data],
    enabled: data != null && (escala?.membros.length ?? 0) === 0,
    queryFn: async () => {
      const { data: linhas, error } = await supabase
        .from("escalas")
        .select("id, data, escala_membros(funcao_id, cadastro_id, detalhe)")
        .eq("atividade_id", atividade.id)
        .lt("data", data!)
        .order("data", { ascending: false })
        .limit(5);
      if (error) throw error;
      return (linhas ?? []).find((l) => (l.escala_membros ?? []).length > 0) ?? null;
    },
  });

  const busca = useQuery({
    queryKey: ["atividade-buscar", atividade.id, termo.trim()],
    enabled: data != null && termo.trim().length >= 2,
    queryFn: async () => {
      const { data: r, error } = await supabase.rpc("atividade_buscar_membros", {
        _atividade_id: atividade.id,
        _termo: termo.trim(),
      });
      if (error) throw error;
      return r ?? [];
    },
  });

  /** Garante a escala da data e devolve o id. */
  const garantirEscala = async () => {
    if (escala) return escala.id;
    const { data: linha, error } = await supabase
      .from("escalas")
      .upsert({ atividade_id: atividade.id, data: data! }, { onConflict: "atividade_id,data" })
      .select("id")
      .single();
    if (error) throw error;
    return linha.id;
  };

  const adicionar = useMutation({
    mutationFn: async (p: { id: string; nome: string }) => {
      if (!funcaoId) throw new Error("funcao");
      const escalaId = await garantirEscala();
      const { error } = await supabase.from("escala_membros").insert({
        escala_id: escalaId,
        funcao_id: funcaoId,
        cadastro_id: p.id,
        detalhe: detalhe.trim() || null,
      });
      if (error) throw error;
      await registrarAuditoria({
        acao: "escalou",
        entidade: "atividade",
        entidadeId: atividade.id,
        detalhe: `${p.nome} em ${dataParaBR(data)}`,
      });
    },
    onSuccess: async () => {
      setErro("");
      setTermo("");
      await atualizar();
    },
    onError: (e) =>
      setErro(
        (e as Error).message === "funcao"
          ? "Escolha a função antes de escalar."
          : (e as { code?: string }).code === "23505"
            ? "Essa pessoa já está nessa função nesta data."
            : mensagemErro(e),
      ),
  });

  const remover = useMutation({
    mutationFn: async (m: Escalado) => {
      const { error } = await supabase.from("escala_membros").delete().eq("id", m.id);
      if (error) throw error;
      await registrarAuditoria({
        acao: "tirou da escala",
        entidade: "atividade",
        entidadeId: atividade.id,
        detalhe: `${m.nome} em ${dataParaBR(data)}`,
      });
    },
    onSuccess: async () => {
      setErro("");
      await atualizar();
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const copiar = useMutation({
    mutationFn: async () => {
      const origem = anterior.data?.escala_membros ?? [];
      if (origem.length === 0) return;
      const escalaId = await garantirEscala();
      const { error } = await supabase.from("escala_membros").insert(
        origem.map((m) => ({
          escala_id: escalaId,
          funcao_id: m.funcao_id,
          cadastro_id: m.cadastro_id,
          detalhe: m.detalhe,
        })),
      );
      if (error) throw error;
    },
    onSuccess: async () => {
      setErro("");
      await atualizar();
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const salvarObservacao = useMutation({
    mutationFn: async () => {
      const escalaId = await garantirEscala();
      const { error } = await supabase
        .from("escalas")
        .update({ observacao: observacao.trim() || null })
        .eq("id", escalaId);
      if (error) throw error;
    },
    onSuccess: async () => {
      setErro("");
      await atualizar();
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const membros = escala?.membros ?? [];
  const jaNaFuncao = new Set(
    membros.filter((m) => m.funcao_id === funcaoId).map((m) => m.cadastro_id),
  );
  // Sugestões rápidas: integrantes e responsáveis que ainda não estão nesta função.
  const sugestoes = [...atividade.responsaveis, ...atividade.integrantes]
    .filter((p, i, arr) => arr.findIndex((x) => x.cadastroId === p.cadastroId) === i)
    .filter((p) => !jaNaFuncao.has(p.cadastroId));
  const resultados = (busca.data ?? []).filter((p) => !jaNaFuncao.has(p.id));
  const obsMudou = observacao.trim() !== (escala?.observacao ?? "");

  return (
    <Dialog open={data != null} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <CalendarCheck className="h-5 w-5 text-jt-gold" aria-hidden />
            Escala de {data ? `${diaDaSemana(data)}, ${dataParaBR(data)}` : ""}
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            {atividade.nome}. Quem for escalado vê no CRM (tela inicial, sino e Calendário) e
            confirma ou avisa que não pode.
          </DialogDescription>
        </DialogHeader>

        {membros.length === 0 && anterior.data ? (
          <button
            type="button"
            disabled={copiar.isPending}
            onClick={() => copiar.mutate()}
            className="flex items-center gap-2 rounded-xl border border-dashed border-jt-line px-3 py-2 text-left text-sm text-jt-text hover:bg-jt-panel-2"
          >
            <Copy className="h-4 w-4 text-jt-muted" aria-hidden />
            Copiar a escala de {dataParaBR(anterior.data.data)} (
            {anterior.data.escala_membros.length} pessoa
            {anterior.data.escala_membros.length === 1 ? "" : "s"})
          </button>
        ) : null}

        {membros.length > 0 ? (
          <div className="space-y-3">
            {agruparPorFuncao(membros, funcoes).map((g) => (
              <div key={g.funcaoId}>
                <p className="mb-1 text-xs font-medium text-jt-muted">{g.funcao}</p>
                <ul className="divide-y divide-jt-line rounded-xl border border-jt-line">
                  {g.membros.map((m) => (
                    <li key={m.id} className="flex items-center gap-2 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-jt-text">
                          {m.nome}
                          {m.detalhe ? <span className="text-jt-muted"> · {m.detalhe}</span> : null}
                        </p>
                        {m.status === "recusado" && m.motivo ? (
                          <p className="truncate text-xs text-jt-coral">“{m.motivo}”</p>
                        ) : null}
                      </div>
                      <StatusEscalaChip status={m.status} />
                      <button
                        type="button"
                        aria-label={`Tirar ${m.nome} da escala`}
                        title="Tirar da escala"
                        disabled={remover.isPending}
                        onClick={() => remover.mutate(m)}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2 hover:text-jt-coral"
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : null}

        <div className="space-y-2 rounded-xl bg-jt-panel-2 p-3">
          <p className="flex items-center gap-1.5 text-sm font-medium text-jt-text">
            <Plus className="h-4 w-4" aria-hidden /> Escalar alguém
          </p>
          {ativas.length === 0 ? (
            <p className="text-xs text-jt-muted">
              Nenhuma função de escala ativa. Cadastre em Atividades fixas › Funções de escala.
            </p>
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <SelectCampo
                  opcoes={ativas.map((f) => ({ valor: f.id, rotulo: f.nome }))}
                  valor={funcaoId}
                  onValueChange={setFuncaoId}
                  placeholder="Função"
                />
                <TextInput
                  value={detalhe}
                  onValueChange={setDetalhe}
                  placeholder="Detalhe (opcional, ex.: Teclado)"
                  aria-label="Detalhe da função"
                />
              </div>
              {sugestoes.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {sugestoes.slice(0, 24).map((p) => (
                    <button
                      key={p.cadastroId}
                      type="button"
                      disabled={adicionar.isPending}
                      onClick={() => adicionar.mutate({ id: p.cadastroId, nome: p.nome })}
                      className="rounded-full border border-jt-line bg-jt-panel px-2.5 py-1 text-xs text-jt-text hover:border-jt-gold"
                    >
                      {p.nome}
                    </button>
                  ))}
                </div>
              ) : null}
              <TextInput
                value={termo}
                onValueChange={setTermo}
                placeholder="Buscar outra pessoa pelo nome"
                aria-label="Buscar pessoa para escalar"
              />
              {termo.trim().length >= 2 ? (
                <ul className="max-h-48 overflow-y-auto rounded-xl border border-jt-line bg-jt-panel">
                  {busca.isLoading ? (
                    <li className="px-3 py-2 text-xs text-jt-muted">Buscando…</li>
                  ) : resultados.length === 0 ? (
                    <li className="px-3 py-2 text-xs text-jt-muted">Ninguém com esse nome.</li>
                  ) : (
                    resultados.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          disabled={adicionar.isPending}
                          onClick={() => adicionar.mutate(p)}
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
            </>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="escala-observacao" className="text-sm font-medium text-jt-text">
            Observação para a equipe
          </label>
          <div className="flex gap-2">
            <TextInput
              id="escala-observacao"
              value={observacao}
              onValueChange={setObservacao}
              placeholder="Ex.: chegar 30 min antes para passar o som"
            />
            {obsMudou ? (
              <PillButton
                variante="outline"
                className="h-10 shrink-0 px-4"
                disabled={salvarObservacao.isPending}
                onClick={() => salvarObservacao.mutate()}
              >
                Salvar
              </PillButton>
            ) : null}
          </div>
        </div>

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
