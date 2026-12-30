import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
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
import { Bloco, PageHeader, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import { CHAVE_ALERTAS } from "@/lib/alertas";
import {
  atividadesAusentes,
  AVISO_MIGRACAO_ATIVIDADES,
  CHAVE_ATIVIDADES,
  type TipoAtividade,
} from "@/lib/atividades";
import { mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/atividades/tipos")({
  head: () => ({
    meta: [
      { title: "Tipos de atividade — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Tipos das atividades fixas e o padrão de alerta." },
      { property: "og:title", content: "Tipos de atividade — AD CRM" },
      { property: "og:description", content: "Tipos das atividades fixas e o padrão de alerta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TiposAtividade,
});

const CHAVE_TIPOS = ["atividade-tipos"];

function TiposAtividade() {
  const queryClient = useQueryClient();
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "atividades_gerenciar" }, acesso);

  const consulta = useQuery({
    queryKey: CHAVE_TIPOS,
    enabled: pode,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_tipos")
        .select("id, nome, faltas_para_alerta, ativo")
        .order("nome");
      if (error) throw error;
      return (data ?? []) as TipoAtividade[];
    },
  });

  // Quantas atividades usam cada tipo: tipo em uso não pode ser excluído.
  const usos = useQuery({
    queryKey: [...CHAVE_TIPOS, "usos"],
    enabled: pode,
    queryFn: async () => {
      const { data, error } = await supabase.from("atividades").select("tipo_id");
      if (error) throw error;
      const contagem = new Map<string, number>();
      for (const a of data ?? []) contagem.set(a.tipo_id, (contagem.get(a.tipo_id) ?? 0) + 1);
      return contagem;
    },
  });

  const [excluindo, setExcluindo] = useState<TipoAtividade | null>(null);

  const [nome, setNome] = useState("");
  const [faltas, setFaltas] = useState("3");
  const [erro, setErro] = useState("");

  const atualizar = async () => {
    await queryClient.invalidateQueries({ queryKey: CHAVE_TIPOS });
    await queryClient.invalidateQueries({ queryKey: CHAVE_ATIVIDADES });
    await queryClient.invalidateQueries({ queryKey: CHAVE_ALERTAS });
  };

  const validarFaltas = (v: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error("faltas");
    return n;
  };
  const mensagem = (e: unknown) =>
    (e as Error).message === "faltas"
      ? "Use um número de 1 a 20."
      : (e as Error).message === "nome"
        ? "Dê um nome ao tipo."
        : (e as { code?: string }).code === "23505"
          ? "Já existe um tipo com esse nome."
          : (e as { code?: string }).code === "23503"
            ? "Este tipo ainda é usado por atividades. Mude o tipo delas ou apenas desative o tipo."
            : mensagemErro(e);

  const criar = useMutation({
    mutationFn: async () => {
      if (!nome.trim()) throw new Error("nome");
      const { error } = await supabase
        .from("atividade_tipos")
        .insert({ nome: nome.trim(), faltas_para_alerta: validarFaltas(faltas) });
      if (error) throw error;
    },
    onSuccess: async () => {
      setNome("");
      setFaltas("3");
      setErro("");
      await atualizar();
    },
    onError: (e) => setErro(mensagem(e)),
  });

  const alterar = useMutation({
    mutationFn: async ({
      id,
      ...campos
    }: {
      id: string;
      faltas_para_alerta?: number;
      ativo?: boolean;
    }) => {
      const { error } = await supabase.from("atividade_tipos").update(campos).eq("id", id);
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
      const { error } = await supabase.from("atividade_tipos").delete().eq("id", id);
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
        <PageHeader titulo="Tipos de atividade" />
        <Carregando />
      </>
    );
  }
  if (!pode) {
    return (
      <>
        <PageHeader titulo="Tipos de atividade" />
        <SemPermissao mensagem="Sua conta não tem a permissão “Criar e gerenciar atividades fixas”." />
      </>
    );
  }
  if (consulta.error && atividadesAusentes(consulta.error)) {
    return (
      <>
        <PageHeader titulo="Tipos de atividade" />
        <p className="rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-muted">
          {AVISO_MIGRACAO_ATIVIDADES}
        </p>
      </>
    );
  }

  const tipos = consulta.data ?? [];

  return (
    <>
      <PageHeader
        titulo="Tipos de atividade"
        descricao="Cada tipo traz o número padrão de faltas seguidas que gera alerta. Cada atividade pode usar um número próprio."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Bloco titulo="Tipos" className="lg:col-span-2">
          {consulta.isLoading ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : tipos.length === 0 ? (
            <VazioBloco>Nenhum tipo cadastrado.</VazioBloco>
          ) : (
            <ul className="divide-y divide-jt-line">
              {tipos.map((t) => (
                <LinhaTipo
                  key={t.id}
                  tipo={t}
                  salvando={alterar.isPending}
                  onFaltas={(v) => {
                    try {
                      alterar.mutate({ id: t.id, faltas_para_alerta: validarFaltas(v) });
                    } catch (e) {
                      setErro(mensagem(e));
                    }
                  }}
                  onAtivo={(ativo) => alterar.mutate({ id: t.id, ativo })}
                  emUso={usos.data?.get(t.id) ?? 0}
                  onExcluir={() => setExcluindo(t)}
                />
              ))}
            </ul>
          )}
          {erro ? <p className="mt-3 text-xs text-jt-coral">{erro}</p> : null}
        </Bloco>

        <Bloco titulo="Novo tipo" descricao="Ex.: Discipulado, Intercessão, Culto de jovens">
          <div className="space-y-3">
            <TextInput
              value={nome}
              onValueChange={setNome}
              placeholder="Nome do tipo"
              aria-label="Nome do tipo"
            />
            <label className="flex items-center gap-2 text-sm text-jt-muted">
              Alerta após
              <TextInput
                type="number"
                min={1}
                max={20}
                inputMode="numeric"
                value={faltas}
                onValueChange={setFaltas}
                aria-label="Faltas seguidas para alertar"
                className="w-20"
              />
              faltas seguidas
            </label>
            <PillButton
              className="h-9 rounded-full px-4 text-[13px]"
              disabled={criar.isPending}
              onClick={() => criar.mutate()}
            >
              <Plus className="h-4 w-4" aria-hidden /> Adicionar tipo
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
            <AlertDialogTitle className="font-display">Excluir este tipo?</AlertDialogTitle>
            <AlertDialogDescription className="text-jt-muted">
              {excluindo ? `"${excluindo.nome}" será removido permanentemente.` : ""} Essa ação não
              pode ser desfeita. Para só tirar o tipo das opções, use Desativar.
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

function LinhaTipo({
  tipo,
  salvando,
  onFaltas,
  onAtivo,
  emUso,
  onExcluir,
}: {
  tipo: TipoAtividade;
  salvando: boolean;
  onFaltas: (v: string) => void;
  onAtivo: (ativo: boolean) => void;
  emUso: number;
  onExcluir: () => void;
}) {
  const [faltas, setFaltas] = useState(String(tipo.faltas_para_alerta));
  const mudou = faltas !== String(tipo.faltas_para_alerta);
  return (
    <li className={cn("flex flex-wrap items-center gap-3 py-3", !tipo.ativo && "opacity-60")}>
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium text-jt-text">{tipo.nome}</span>
        <span className="ml-2 text-xs text-jt-muted">
          {emUso === 0 ? "sem atividades" : emUso === 1 ? "1 atividade" : `${emUso} atividades`}
        </span>
      </span>
      <label className="flex items-center gap-2 text-xs text-jt-muted">
        Alerta após
        <TextInput
          type="number"
          min={1}
          max={20}
          inputMode="numeric"
          value={faltas}
          onValueChange={setFaltas}
          aria-label={`Faltas seguidas para alertar em ${tipo.nome}`}
          className="h-8 w-16"
        />
        faltas
      </label>
      {mudou ? (
        <PillButton
          className="h-8 rounded-full px-3 text-xs"
          disabled={salvando}
          onClick={() => onFaltas(faltas)}
        >
          Salvar
        </PillButton>
      ) : null}
      <button
        type="button"
        onClick={() => onAtivo(!tipo.ativo)}
        className="text-xs font-medium text-jt-gold hover:underline"
      >
        {tipo.ativo ? "Desativar" : "Reativar"}
      </button>
      <button
        type="button"
        onClick={onExcluir}
        disabled={emUso > 0}
        title={
          emUso > 0
            ? "Em uso: mude o tipo das atividades ou apenas desative este tipo."
            : "Excluir tipo"
        }
        aria-label={`Excluir o tipo ${tipo.nome}`}
        className="inline-flex items-center gap-1 text-xs font-medium text-jt-coral hover:underline disabled:cursor-not-allowed disabled:text-jt-muted disabled:no-underline"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Excluir
      </button>
    </li>
  );
}
