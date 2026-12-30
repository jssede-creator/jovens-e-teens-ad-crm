import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
import { Bloco, PageHeader, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import {
  AVISO_MIGRACAO_ESCALAS,
  carregarFuncoes,
  CHAVE_ESCALAS,
  CHAVE_FUNCOES,
  type FuncaoEscala,
} from "@/lib/escalas";
import { mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/atividades/funcoes")({
  head: () => ({
    meta: [
      { title: "Funções de escala — AD CRM | Jovens e Teens AD" },
      {
        name: "description",
        content: "Recepção, Louvor, Músicos e as outras funções das escalas.",
      },
      { property: "og:title", content: "Funções de escala — AD CRM" },
      { property: "og:description", content: "As funções usadas nas escalas das atividades." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FuncoesEscala,
});

function FuncoesEscala() {
  const queryClient = useQueryClient();
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "atividades_gerenciar" }, acesso);

  const consulta = useQuery({ queryKey: CHAVE_FUNCOES, enabled: pode, queryFn: carregarFuncoes });

  // Quantas pessoas já foram escaladas em cada função: função em uso não pode ser excluída.
  const usos = useQuery({
    queryKey: [...CHAVE_FUNCOES, "usos"],
    enabled: pode && Boolean(consulta.data),
    queryFn: async () => {
      const { data, error } = await supabase.from("escala_membros").select("funcao_id");
      if (error) throw error;
      const contagem = new Map<string, number>();
      for (const m of data ?? []) contagem.set(m.funcao_id, (contagem.get(m.funcao_id) ?? 0) + 1);
      return contagem;
    },
  });

  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [excluindo, setExcluindo] = useState<FuncaoEscala | null>(null);

  const atualizar = async () => {
    await queryClient.invalidateQueries({ queryKey: CHAVE_FUNCOES });
    await queryClient.invalidateQueries({ queryKey: CHAVE_ESCALAS });
  };

  const mensagem = (e: unknown) =>
    (e as Error).message === "nome"
      ? "Dê um nome à função."
      : (e as { code?: string }).code === "23505"
        ? "Já existe uma função com esse nome."
        : (e as { code?: string }).code === "23503"
          ? "Esta função já foi usada em escalas. Desative em vez de excluir."
          : mensagemErro(e);

  const criar = useMutation({
    mutationFn: async () => {
      if (!nome.trim()) throw new Error("nome");
      const { error } = await supabase.from("escala_funcoes").insert({ nome: nome.trim() });
      if (error) throw error;
    },
    onSuccess: async () => {
      setNome("");
      setErro("");
      await atualizar();
    },
    onError: (e) => setErro(mensagem(e)),
  });

  const alternar = useMutation({
    mutationFn: async (f: FuncaoEscala) => {
      const { error } = await supabase
        .from("escala_funcoes")
        .update({ ativo: !f.ativo })
        .eq("id", f.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setErro("");
      await atualizar();
    },
    onError: (e) => setErro(mensagem(e)),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("escala_funcoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setErro("");
      setExcluindo(null);
      await atualizar();
    },
    onError: (e) => {
      setExcluindo(null);
      setErro(mensagem(e));
    },
  });

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Funções de escala" />
        <Carregando />
      </>
    );
  }
  if (!pode) {
    return (
      <>
        <PageHeader titulo="Funções de escala" />
        <SemPermissao mensagem="Sua conta não tem a permissão “Criar e gerenciar atividades fixas”." />
      </>
    );
  }
  if (consulta.data === null) {
    return (
      <>
        <PageHeader titulo="Funções de escala" />
        <VazioBloco>{AVISO_MIGRACAO_ESCALAS}</VazioBloco>
      </>
    );
  }

  const funcoes = consulta.data ?? [];

  return (
    <>
      <PageHeader
        titulo="Funções de escala"
        descricao="As funções que aparecem ao montar a escala de uma atividade. Detalhes como o instrumento são escritos na hora de escalar."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Bloco titulo="Funções" className="lg:col-span-2">
          {consulta.isLoading ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : funcoes.length === 0 ? (
            <VazioBloco>Nenhuma função cadastrada.</VazioBloco>
          ) : (
            <ul className="divide-y divide-jt-line">
              {funcoes.map((f) => {
                const emUso = usos.data?.get(f.id) ?? 0;
                return (
                  <li
                    key={f.id}
                    className={cn(
                      "flex flex-wrap items-center gap-3 py-3",
                      !f.ativo && "opacity-60",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium text-jt-text">{f.nome}</span>
                      <span className="ml-2 text-xs text-jt-muted">
                        {emUso === 0
                          ? "nunca usada"
                          : emUso === 1
                            ? "1 pessoa escalada"
                            : `${emUso} pessoas escaladas`}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={alternar.isPending}
                      onClick={() => alternar.mutate(f)}
                      className="text-xs font-medium text-jt-gold hover:underline"
                    >
                      {f.ativo ? "Desativar" : "Reativar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExcluindo(f)}
                      disabled={emUso > 0}
                      title={
                        emUso > 0
                          ? "Já usada em escalas: desative para tirar das opções."
                          : "Excluir função"
                      }
                      aria-label={`Excluir a função ${f.nome}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-jt-coral hover:underline disabled:cursor-not-allowed disabled:text-jt-muted disabled:no-underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Excluir
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {erro ? <p className="mt-3 text-xs text-jt-coral">{erro}</p> : null}
        </Bloco>

        <Bloco titulo="Nova função" descricao="Ex.: Mídia, Som, Intercessão, Infantil">
          <div className="space-y-3">
            <TextInput
              value={nome}
              onValueChange={setNome}
              placeholder="Nome da função"
              aria-label="Nome da função"
            />
            <PillButton
              className="h-9 rounded-full px-4 text-[13px]"
              disabled={criar.isPending}
              onClick={() => criar.mutate()}
            >
              <Plus className="h-4 w-4" aria-hidden /> Adicionar função
            </PillButton>
          </div>
        </Bloco>
      </div>

      <AlertDialog
        open={excluindo !== null}
        onOpenChange={(v) => {
          if (!v) setExcluindo(null);
        }}
      >
        <AlertDialogContent className="border-jt-line bg-jt-panel text-jt-text">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir esta função?</AlertDialogTitle>
            <AlertDialogDescription className="text-jt-muted">
              {excluindo ? `"${excluindo.nome}" será removida permanentemente.` : ""} Essa ação não
              pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-jt-line bg-transparent text-jt-text hover:bg-jt-panel-2">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={excluir.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (excluindo) excluir.mutate(excluindo.id);
              }}
              className="bg-jt-coral text-white hover:brightness-110"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
