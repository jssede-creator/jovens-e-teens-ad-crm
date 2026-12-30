import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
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
    </>
  );
}

function LinhaTipo({
  tipo,
  salvando,
  onFaltas,
  onAtivo,
}: {
  tipo: TipoAtividade;
  salvando: boolean;
  onFaltas: (v: string) => void;
  onAtivo: (ativo: boolean) => void;
}) {
  const [faltas, setFaltas] = useState(String(tipo.faltas_para_alerta));
  const mudou = faltas !== String(tipo.faltas_para_alerta);
  return (
    <li className={cn("flex flex-wrap items-center gap-3 py-3", !tipo.ativo && "opacity-60")}>
      <span className="min-w-0 flex-1 truncate font-medium text-jt-text">{tipo.nome}</span>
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
    </li>
  );
}
