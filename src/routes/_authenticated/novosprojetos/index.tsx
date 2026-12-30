import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Archive,
  ArchiveRestore,
  GripVertical,
  KanbanSquare,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Field, PillButton, TextInput } from "@/components/cadastro/ui";
import { DataCampo, SelectCampo } from "@/components/crm/campos";
import { PageHeader } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { usePreferencia } from "@/lib/preferencias";
import { criarTarefasPadrao } from "@/lib/tarefas";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/novosprojetos/")({
  head: () => ({
    meta: [
      { title: "Projetos — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Quadro dos projetos do ministério, da ideia à entrega." },
      { property: "og:title", content: "Projetos — AD CRM" },
      {
        property: "og:description",
        content: "Quadro dos projetos do ministério, da ideia à entrega.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NovosProjetos,
});

type Status = "ideias" | "planejado" | "em_andamento" | "revisao" | "concluido";

type Projeto = {
  id: string;
  titulo: string;
  descricao: string | null;
  status: Status;
  responsavel: string | null;
  prazo: string | null;
  concluido_em: string | null;
  arquivado_em: string | null;
};

/** Dias em "Concluído" até o projeto sair do quadro (mesmo valor da migração). */
const DIAS_PARA_ARQUIVAR = 30;
const UM_DIA = 24 * 60 * 60 * 1000;

/** Quantos dias faltam para um projeto concluído ser arquivado. */
function diasParaArquivar(concluidoEm: string | null): number | null {
  if (!concluidoEm) return null;
  const passados = Math.floor((Date.now() - new Date(concluidoEm).getTime()) / UM_DIA);
  return Math.max(DIAS_PARA_ARQUIVAR - passados, 0);
}

const dataCurta = (iso: string | null) => (iso ? dataParaBR(iso.slice(0, 10)) : "—");

/** Código de erro do PostgREST quando a coluna ou a função ainda não existe. */
const faltaMigracao = (e: { code?: string } | null) =>
  !!e && ["42703", "PGRST204", "PGRST202", "42883"].includes(e.code ?? "");

const COLUNAS: { chave: Status; rotulo: string; ponto: string }[] = [
  { chave: "ideias", rotulo: "Ideias", ponto: "bg-jt-muted" },
  { chave: "planejado", rotulo: "Planejado", ponto: "bg-jt-blue" },
  { chave: "em_andamento", rotulo: "Em andamento", ponto: "bg-blue-500" },
  { chave: "revisao", rotulo: "Revisão", ponto: "bg-violet-500" },
  { chave: "concluido", rotulo: "Concluído", ponto: "bg-jt-success" },
];

const FORM_VAZIO = {
  titulo: "",
  descricao: "",
  status: "ideias" as Status,
  responsavel: "",
  prazo: "",
};
type Formulario = typeof FORM_VAZIO;

function ProjetoDialog({
  aberto,
  onOpenChange,
  editando,
  statusInicial,
  onSalvar,
  salvando,
  erro,
}: {
  aberto: boolean;
  onOpenChange: (v: boolean) => void;
  editando: Projeto | null;
  statusInicial: Status;
  onSalvar: (form: Formulario) => void;
  salvando: boolean;
  erro: string;
}) {
  const [form, setForm] = useState<Formulario>(FORM_VAZIO);
  const [erroTitulo, setErroTitulo] = useState("");
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);

  const chave = aberto ? (editando?.id ?? `novo-${statusInicial}`) : null;
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setErroTitulo("");
    setForm(
      editando
        ? {
            titulo: editando.titulo,
            descricao: editando.descricao ?? "",
            status: editando.status,
            responsavel: editando.responsavel ?? "",
            prazo: editando.prazo ?? "",
          }
        : { ...FORM_VAZIO, status: statusInicial },
    );
  }

  const campo = <K extends keyof Formulario>(nome: K, valor: Formulario[K]) =>
    setForm((atual) => ({ ...atual, [nome]: valor }));

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <KanbanSquare className="h-5 w-5 text-jt-gold" aria-hidden />
            {editando ? "Editar projeto" : "Novo projeto"}
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            O projeto aparece na coluna escolhida e pode ser movido depois.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Título" obrigatorio erro={erroTitulo}>
            <TextInput
              placeholder="Ex.: Retiro de jovens 2027"
              value={form.titulo}
              onValueChange={(v) => {
                campo("titulo", v);
                setErroTitulo("");
              }}
            />
          </Field>
          <Field label="Descrição">
            <textarea
              value={form.descricao}
              onChange={(e) => campo("descricao", e.target.value)}
              rows={3}
              className="w-full rounded-[12px] border border-jt-line bg-jt-panel-2 p-3 text-sm text-jt-text placeholder:text-jt-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold"
              placeholder="O que precisa acontecer?"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Coluna">
              <SelectCampo
                opcoes={COLUNAS.map((c) => ({ valor: c.chave, rotulo: c.rotulo }))}
                placeholder="Selecione"
                valor={form.status}
                onValueChange={(v) => campo("status", v as Status)}
              />
            </Field>
            <Field label="Responsável">
              <TextInput
                value={form.responsavel}
                onValueChange={(v) => campo("responsavel", v)}
                placeholder="Nome de quem toca"
              />
            </Field>
          </div>
          <Field label="Prazo">
            <DataCampo valor={form.prazo} onValueChange={(v) => campo("prazo", v)} />
          </Field>
          {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}
        </div>

        <DialogFooter>
          <PillButton variante="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </PillButton>
          <PillButton
            disabled={salvando}
            onClick={() => {
              if (!form.titulo.trim()) {
                setErroTitulo("Campo obrigatório.");
                return;
              }
              onSalvar(form);
            }}
          >
            {editando ? "Salvar alterações" : "Criar projeto"}
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NovosProjetos() {
  const queryClient = useQueryClient();
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "projetos" }, acesso);
  const podeGerenciar = podeVer({ tipo: "modulo", modulo: "projetos_gerenciar" }, acesso);

  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Projeto | null>(null);
  const [statusInicial, setStatusInicial] = useState<Status>("ideias");
  const [erro, setErro] = useState("");
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<Status | null>(null);
  const [visao, setVisao] = usePreferencia<"quadro" | "arquivados">("projetos", "visao", "quadro", [
    "quadro",
    "arquivados",
  ]);

  const consulta = useQuery({
    queryKey: ["projetos"],
    enabled: pode,
    queryFn: async (): Promise<{ projetos: Projeto[]; temArquivo: boolean }> => {
      // Antes de listar, arquiva o que está concluído há mais de 30 dias.
      const rotina = await supabase.rpc("arquivar_projetos_concluidos");
      const completo = await supabase
        .from("projetos")
        .select("id, titulo, descricao, status, responsavel, prazo, concluido_em, arquivado_em")
        .order("ordem")
        .order("created_at");
      if (!completo.error) {
        return {
          projetos: (completo.data ?? []).map((p) => ({ ...p, status: p.status as Status })),
          temArquivo: !faltaMigracao(rotina.error),
        };
      }
      if (!faltaMigracao(completo.error)) throw completo.error;

      // Migração de arquivamento ainda não aplicada: o quadro funciona como antes.
      const { data, error } = await supabase
        .from("projetos")
        .select("id, titulo, descricao, status, responsavel, prazo")
        .order("ordem")
        .order("created_at");
      if (error) throw error;
      return {
        projetos: (data ?? []).map((p) => ({
          ...p,
          status: p.status as Status,
          concluido_em: null,
          arquivado_em: null,
        })),
        temArquivo: false,
      };
    },
  });

  const salvar = useMutation({
    mutationFn: async (form: Formulario) => {
      const registro = {
        titulo: form.titulo.trim(),
        descricao: form.descricao.trim() || null,
        status: form.status,
        responsavel: form.responsavel.trim() || null,
        prazo: form.prazo || null,
      };
      if (editando) {
        const { error } = await supabase.from("projetos").update(registro).eq("id", editando.id);
        if (error) throw error;
        await registrarAuditoria({
          acao: "editou",
          entidade: "projeto",
          entidadeId: editando.id,
          detalhe: registro.titulo,
        });
        return;
      }
      const { data, error } = await supabase
        .from("projetos")
        .insert(registro)
        .select("id")
        .single();
      if (error) throw error;

      // O projeto nasce com as fases padrão do ministério em Tarefas.
      try {
        await criarTarefasPadrao(data.id);
      } catch {
        // Sem as tarefas o projeto ainda serve; a tela de Tarefas avisa.
      }

      await registrarAuditoria({
        acao: "criou",
        entidade: "projeto",
        entidadeId: data.id,
        detalhe: registro.titulo,
      });
    },
    onSuccess: async () => {
      setAberto(false);
      setEditando(null);
      setErro("");
      await queryClient.invalidateQueries({ queryKey: ["projetos"] });
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const mover = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Status }) => {
      const { error } = await supabase.from("projetos").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projetos"] });
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const arquivar = useMutation({
    mutationFn: async ({ p, arquivar }: { p: Projeto; arquivar: boolean }) => {
      const mudanca = arquivar
        ? { arquivado_em: new Date().toISOString() }
        : // Ao desarquivar um concluído, o prazo de 30 dias recomeça.
          {
            arquivado_em: null,
            ...(p.status === "concluido" ? { concluido_em: new Date().toISOString() } : {}),
          };
      const { error } = await supabase.from("projetos").update(mudanca).eq("id", p.id);
      if (error) throw error;
      await registrarAuditoria({
        acao: arquivar ? "arquivou" : "desarquivou",
        entidade: "projeto",
        entidadeId: p.id,
        detalhe: p.titulo,
      });
    },
    onSuccess: async () => {
      setErro("");
      await queryClient.invalidateQueries({ queryKey: ["projetos"] });
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const excluir = useMutation({
    mutationFn: async (p: Projeto) => {
      const { error } = await supabase.from("projetos").delete().eq("id", p.id);
      if (error) throw error;
      await registrarAuditoria({
        acao: "excluiu",
        entidade: "projeto",
        entidadeId: p.id,
        detalhe: p.titulo,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projetos"] });
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const temArquivo = consulta.data?.temArquivo ?? false;
  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = consulta.data?.projetos ?? [];
    if (!termo) return lista;
    return lista.filter((p) =>
      [p.titulo, p.descricao ?? "", p.responsavel ?? ""].some((v) =>
        v.toLowerCase().includes(termo),
      ),
    );
  }, [consulta.data, busca]);
  const projetos = useMemo(() => filtrados.filter((p) => !p.arquivado_em), [filtrados]);
  const arquivados = useMemo(
    () =>
      filtrados
        .filter((p) => p.arquivado_em)
        .sort((a, b) => (b.arquivado_em ?? "").localeCompare(a.arquivado_em ?? "")),
    [filtrados],
  );
  const verArquivados = temArquivo && visao === "arquivados";

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Projetos" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Projetos" />
        <SemPermissao mensagem="Sua conta não tem permissão para ver os projetos do ministério." />
      </>
    );
  }

  const abrirNovo = (status: Status) => {
    setEditando(null);
    setStatusInicial(status);
    setErro("");
    setAberto(true);
  };

  return (
    <>
      <PageHeader
        titulo="Projetos"
        descricao={
          verArquivados
            ? `${arquivados.length} projeto(s) arquivado(s). Desarquive para voltar ao quadro.`
            : `${projetos.length} projeto(s) da ideia até a entrega. Arraste um cartão para mudar de coluna.`
        }
        acoes={
          <div className="flex flex-col items-end gap-2">
            <div className="relative w-full max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-jt-muted"
                aria-hidden
              />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar projeto…"
                aria-label="Buscar projeto"
                className="h-9 w-64 rounded-full border border-jt-line bg-jt-panel-2 pl-8 pr-3 text-sm text-jt-text placeholder:text-jt-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold"
              />
            </div>
            {podeGerenciar ? (
              <PillButton
                onClick={() => abrirNovo("ideias")}
                className="h-9 rounded-full px-4 text-[13px]"
              >
                <Plus className="h-4 w-4" aria-hidden /> Novo projeto
              </PillButton>
            ) : null}
          </div>
        }
      />

      {temArquivo ? (
        <div
          role="tablist"
          aria-label="Visualização dos projetos"
          className="mb-4 inline-flex rounded-full border border-jt-line bg-jt-panel p-1"
        >
          {(
            [
              { valor: "quadro", rotulo: "Quadro", total: projetos.length },
              { valor: "arquivados", rotulo: "Arquivados", total: arquivados.length },
            ] as const
          ).map((aba) => (
            <button
              key={aba.valor}
              type="button"
              role="tab"
              aria-selected={visao === aba.valor}
              onClick={() => setVisao(aba.valor)}
              className={cn(
                "flex min-h-8 items-center gap-1.5 rounded-full px-4 text-xs font-medium transition",
                visao === aba.valor ? "bg-jt-blue text-white" : "text-jt-muted hover:text-jt-text",
              )}
            >
              {aba.rotulo}
              <span className="num opacity-70">{aba.total}</span>
            </button>
          ))}
        </div>
      ) : null}

      {erro ? <p className="mb-3 text-xs text-jt-coral">{erro}</p> : null}

      {verArquivados ? (
        <ListaArquivados
          projetos={arquivados}
          carregando={consulta.isLoading}
          podeGerenciar={podeGerenciar}
          onDesarquivar={(p) => arquivar.mutate({ p, arquivar: false })}
          onExcluir={(p) => excluir.mutate(p)}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {COLUNAS.map((coluna) => {
            const daColuna = projetos.filter((p) => p.status === coluna.chave);
            return (
              <section
                key={coluna.chave}
                onDragOver={(e) => {
                  if (!podeGerenciar || !arrastando) return;
                  e.preventDefault();
                  setAlvo(coluna.chave);
                }}
                onDragLeave={() => setAlvo((atual) => (atual === coluna.chave ? null : atual))}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/plain") || arrastando;
                  setAlvo(null);
                  setArrastando(null);
                  if (!id || !podeGerenciar) return;
                  const atual = projetos.find((p) => p.id === id);
                  if (!atual || atual.status === coluna.chave) return;
                  mover.mutate({ id, status: coluna.chave });
                }}
                className={cn(
                  "rounded-[20px] border bg-jt-panel p-3 transition",
                  alvo === coluna.chave && arrastando
                    ? "border-jt-gold bg-jt-panel-2"
                    : "border-jt-line",
                )}
              >
                <header className="mb-3 flex items-center gap-2 px-1">
                  <span className={cn("h-2 w-2 rounded-full", coluna.ponto)} />
                  <h2 className="text-sm font-semibold text-jt-text">{coluna.rotulo}</h2>
                  <span className="num text-xs text-jt-muted">{daColuna.length}</span>
                  {podeGerenciar ? (
                    <button
                      type="button"
                      aria-label={`Novo projeto em ${coluna.rotulo}`}
                      onClick={() => abrirNovo(coluna.chave)}
                      className="ml-auto grid h-7 w-7 place-items-center rounded-full text-jt-muted transition hover:bg-jt-panel-2 hover:text-jt-text"
                    >
                      <Plus className="h-4 w-4" aria-hidden />
                    </button>
                  ) : null}
                </header>

                {consulta.isLoading ? (
                  <p className="rounded-xl border border-dashed border-jt-line py-8 text-center text-xs text-jt-muted">
                    Carregando…
                  </p>
                ) : daColuna.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-jt-line py-8 text-center text-xs text-jt-muted">
                    Nada por aqui
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {daColuna.map((p) => (
                      <li
                        key={p.id}
                        draggable={podeGerenciar}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", p.id);
                          e.dataTransfer.effectAllowed = "move";
                          setArrastando(p.id);
                        }}
                        onDragEnd={() => {
                          setArrastando(null);
                          setAlvo(null);
                        }}
                        className={cn(
                          "rounded-xl border border-jt-line bg-jt-panel-2 p-3 transition hover:border-jt-gold/40",
                          podeGerenciar && "cursor-grab active:cursor-grabbing",
                          arrastando === p.id && "opacity-50",
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!podeGerenciar) return;
                              setEditando(p);
                              setErro("");
                              setAberto(true);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="text-sm font-medium leading-snug text-jt-text">
                              {p.titulo}
                            </p>
                            {p.descricao ? (
                              <p className="mt-0.5 line-clamp-2 text-xs text-jt-muted">
                                {p.descricao}
                              </p>
                            ) : null}
                          </button>
                          {podeGerenciar ? (
                            <button
                              type="button"
                              aria-label={`Excluir ${p.titulo}`}
                              onClick={() => excluir.mutate(p)}
                              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-jt-muted transition hover:bg-red-50 hover:text-jt-coral dark:hover:bg-red-950/50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            </button>
                          ) : null}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-jt-muted">
                          {p.responsavel ? <span className="truncate">{p.responsavel}</span> : null}
                          {p.prazo ? <span className="num">{dataParaBR(p.prazo)}</span> : null}
                        </div>

                        {temArquivo && p.status === "concluido" && p.concluido_em ? (
                          <p className="mt-2 flex items-center gap-1 text-[11px] text-jt-muted">
                            <Archive className="h-3 w-3" aria-hidden />
                            {(() => {
                              const dias = diasParaArquivar(p.concluido_em);
                              return dias === 0
                                ? "Vai para Arquivados hoje"
                                : `Vai para Arquivados em ${dias} dia${dias === 1 ? "" : "s"}`;
                            })()}
                          </p>
                        ) : null}

                        {podeGerenciar ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-jt-line px-2.5 py-1 text-[11px] text-jt-muted transition hover:bg-jt-panel hover:text-jt-text"
                              >
                                <GripVertical className="h-3 w-3" aria-hidden />
                                Mover
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="start"
                              className="border-jt-line bg-jt-panel"
                            >
                              {COLUNAS.filter((cc) => cc.chave !== p.status).map((cc) => (
                                <DropdownMenuItem
                                  key={cc.chave}
                                  onClick={() => mover.mutate({ id: p.id, status: cc.chave })}
                                >
                                  <span className={cn("mr-2 h-2 w-2 rounded-full", cc.ponto)} />
                                  {cc.rotulo}
                                </DropdownMenuItem>
                              ))}
                              {temArquivo ? (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => arquivar.mutate({ p, arquivar: true })}
                                  >
                                    <Archive className="mr-2 h-3.5 w-3.5" aria-hidden />
                                    Arquivar agora
                                  </DropdownMenuItem>
                                </>
                              ) : null}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      <ProjetoDialog
        aberto={aberto}
        onOpenChange={setAberto}
        editando={editando}
        statusInicial={statusInicial}
        onSalvar={(form) => salvar.mutate(form)}
        salvando={salvar.isPending}
        erro={erro}
      />
    </>
  );
}

/** Projetos fora do quadro: arquivados à mão ou 30 dias depois de concluídos. */
function ListaArquivados({
  projetos,
  carregando,
  podeGerenciar,
  onDesarquivar,
  onExcluir,
}: {
  projetos: Projeto[];
  carregando: boolean;
  podeGerenciar: boolean;
  onDesarquivar: (p: Projeto) => void;
  onExcluir: (p: Projeto) => void;
}) {
  const rotuloStatus = (s: Status) => COLUNAS.find((c) => c.chave === s)?.rotulo ?? s;
  return (
    <div className="overflow-hidden rounded-xl border border-jt-line bg-jt-panel">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-jt-line text-left text-xs text-jt-muted">
              <th className="px-4 py-3 font-medium">Projeto</th>
              <th className="px-4 py-3 font-medium">Responsável</th>
              <th className="px-4 py-3 font-medium">Situação</th>
              <th className="px-4 py-3 font-medium">Concluído em</th>
              <th className="px-4 py-3 font-medium">Arquivado em</th>
              {podeGerenciar ? <th className="px-4 py-3 text-right font-medium">Ações</th> : null}
            </tr>
          </thead>
          <tbody>
            {carregando ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-jt-muted">
                  Carregando…
                </td>
              </tr>
            ) : projetos.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-jt-muted">
                  Nenhum projeto arquivado. Projetos concluídos vêm para cá depois de{" "}
                  {DIAS_PARA_ARQUIVAR} dias.
                </td>
              </tr>
            ) : (
              projetos.map((p) => {
                const coluna = COLUNAS.find((c) => c.chave === p.status);
                return (
                  <tr key={p.id} className="border-b border-jt-line last:border-0">
                    <td className="max-w-[320px] px-4 py-3">
                      <p className="truncate font-medium text-jt-text">{p.titulo}</p>
                      {p.descricao ? (
                        <p className="truncate text-xs text-jt-muted">{p.descricao}</p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-jt-muted">
                      {p.responsavel ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-jt-text">
                        <span className={cn("h-2 w-2 rounded-full", coluna?.ponto)} />
                        {rotuloStatus(p.status)}
                      </span>
                    </td>
                    <td className="num whitespace-nowrap px-4 py-3 text-jt-muted">
                      {dataCurta(p.concluido_em)}
                    </td>
                    <td className="num whitespace-nowrap px-4 py-3 text-jt-muted">
                      {dataCurta(p.arquivado_em)}
                    </td>
                    {podeGerenciar ? (
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onDesarquivar(p)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-jt-line px-3 py-1 text-xs text-jt-text transition hover:bg-jt-panel-2"
                          >
                            <ArchiveRestore className="h-3.5 w-3.5" aria-hidden />
                            Desarquivar
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir ${p.titulo}`}
                            onClick={() => onExcluir(p)}
                            className="grid h-7 w-7 place-items-center rounded-full text-jt-muted transition hover:bg-red-50 hover:text-jt-coral dark:hover:bg-red-950/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
