import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { hojeISO } from "@/lib/ebd";

/**
 * Escalas das atividades fixas. Cada atividade tem uma escala por data; cada
 * pessoa entra numa função (Recepção, Louvor, Músicos...) e confirma ou
 * recusa. Quem monta: gerência das atividades ou responsáveis da atividade.
 */

export type StatusEscala = "pendente" | "confirmado" | "recusado";

export const STATUS_ESCALA: Record<StatusEscala, { rotulo: string; classe: string }> = {
  pendente: {
    rotulo: "Aguardando resposta",
    classe: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  confirmado: { rotulo: "Confirmado", classe: "bg-jt-success/15 text-jt-success" },
  recusado: { rotulo: "Não pode", classe: "bg-jt-coral/15 text-jt-coral" },
};

export type FuncaoEscala = { id: string; nome: string; ativo: boolean };

export type Escalado = {
  id: string;
  funcao_id: string;
  cadastro_id: string;
  nome: string;
  detalhe: string | null;
  status: StatusEscala;
  motivo: string | null;
};

export type Escala = {
  id: string;
  data: string;
  observacao: string | null;
  membros: Escalado[];
};

export type MinhaEscala = {
  id: string;
  escala_id: string;
  data: string;
  atividade_id: string;
  atividade: string;
  congregacao: string;
  hora_inicio: string;
  hora_fim: string;
  local: string | null;
  funcao: string;
  detalhe: string | null;
  status: StatusEscala;
  motivo: string | null;
  observacao: string | null;
  equipe: { nome: string; funcao: string; detalhe: string | null; status: StatusEscala }[];
};

export type RecusaEscala = {
  id: string;
  escala_id: string;
  data: string;
  atividade_id: string;
  atividade: string;
  nome: string;
  funcao: string;
  motivo: string | null;
  respondido_em: string | null;
};

export const CHAVE_ESCALAS = ["escalas"];
export const CHAVE_FUNCOES = ["escala-funcoes"];

/** Objeto ainda não existe no banco (migração das escalas não aplicada). */
export function escalasAusentes(e: unknown): boolean {
  const codigo = (e as { code?: string } | null)?.code ?? "";
  return ["42P01", "PGRST205", "PGRST204", "PGRST202", "42883"].includes(codigo);
}

export const AVISO_MIGRACAO_ESCALAS =
  "As escalas ainda não existem no banco. Peça para aplicar a migração escalas.";

export async function carregarFuncoes(): Promise<FuncaoEscala[] | null> {
  const { data, error } = await supabase
    .from("escala_funcoes")
    .select("id, nome, ativo")
    .order("nome");
  if (error) {
    if (escalasAusentes(error)) return null;
    throw error;
  }
  return data ?? [];
}

/** Escalas de uma atividade a partir de uma data (padrão: hoje). Nulo antes da migração. */
export async function carregarEscalas(
  atividadeId: string,
  desde = hojeISO(),
): Promise<Escala[] | null> {
  const { data, error } = await supabase
    .from("escalas")
    .select(
      "id, data, observacao, escala_membros(id, funcao_id, cadastro_id, detalhe, status, motivo, cadastros(nome_completo))",
    )
    .eq("atividade_id", atividadeId)
    .gte("data", desde)
    .order("data");
  if (error) {
    if (escalasAusentes(error)) return null;
    throw error;
  }
  return (data ?? []).map((e) => ({
    id: e.id,
    data: e.data,
    observacao: e.observacao,
    membros: (e.escala_membros ?? []).map((m) => ({
      id: m.id,
      funcao_id: m.funcao_id,
      cadastro_id: m.cadastro_id,
      nome: (m.cadastros as { nome_completo: string } | null)?.nome_completo ?? "—",
      detalhe: m.detalhe,
      status: m.status as StatusEscala,
      motivo: m.motivo,
    })),
  }));
}

/** Escalas da própria conta (dos últimos 30 dias em diante). Nulo antes da migração. */
async function carregarMinhasEscalas(): Promise<MinhaEscala[] | null> {
  const { data, error } = await supabase.rpc("minhas_escalas", {});
  if (error) {
    if (escalasAusentes(error)) return null;
    throw error;
  }
  return (data ?? []) as unknown as MinhaEscala[];
}

export function useMinhasEscalas(habilitado = true) {
  return useQuery({
    queryKey: [...CHAVE_ESCALAS, "minhas"],
    enabled: habilitado,
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    queryFn: carregarMinhasEscalas,
  });
}

/** Recusas em escalas futuras que a conta pode resolver (substituir alguém). */
export function useRecusasEscala(habilitado = true) {
  return useQuery({
    queryKey: [...CHAVE_ESCALAS, "recusas"],
    enabled: habilitado,
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    queryFn: async (): Promise<RecusaEscala[] | null> => {
      const { data, error } = await supabase.rpc("escalas_recusas");
      if (error) {
        if (escalasAusentes(error)) return null;
        throw error;
      }
      return (data ?? []) as RecusaEscala[];
    },
  });
}

export function useResponderEscala() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dados: {
      id: string;
      status: "confirmado" | "recusado";
      motivo?: string;
    }) => {
      const { error } = await supabase.rpc("escala_responder", {
        _id: dados.id,
        _status: dados.status,
        _motivo: dados.motivo ?? "",
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE_ESCALAS }),
  });
}

/** Funções da escala agrupadas, na ordem das funções cadastradas. */
export function agruparPorFuncao(membros: Escalado[], funcoes: FuncaoEscala[]) {
  const nomeFuncao = new Map(funcoes.map((f) => [f.id, f.nome]));
  const grupos = new Map<string, Escalado[]>();
  for (const m of membros) grupos.set(m.funcao_id, [...(grupos.get(m.funcao_id) ?? []), m]);
  return [...grupos.entries()]
    .map(([funcaoId, lista]) => ({
      funcaoId,
      funcao: nomeFuncao.get(funcaoId) ?? "—",
      membros: lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    }))
    .sort((a, b) => a.funcao.localeCompare(b.funcao, "pt-BR"));
}
