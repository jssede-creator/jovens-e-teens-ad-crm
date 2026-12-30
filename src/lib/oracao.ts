import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

/**
 * Pedidos de oração. Quem tem conta pede e escolhe quem vê: só a liderança
 * pastoral (sigiloso) ou a equipe de intercessão (com anonimato opcional).
 * Tudo passa por funções do banco, para o anonimato valer de verdade.
 */

export type Visibilidade = "lideranca" | "intercessao";
export type StatusPedido = "aberto" | "respondido" | "encerrado";

export const CATEGORIAS_ORACAO = [
  "Saúde",
  "Família",
  "Vida espiritual",
  "Estudos e trabalho",
  "Relacionamentos",
  "Finanças",
  "Gratidão",
  "Outro",
] as const;

export const VISIBILIDADES: Record<Visibilidade, { rotulo: string; descricao: string }> = {
  lideranca: {
    rotulo: "Só a liderança pastoral",
    descricao: "Sigiloso. Só os pastores e líderes com acesso pastoral veem.",
  },
  intercessao: {
    rotulo: "Equipe de intercessão",
    descricao: "A equipe de intercessão ora por você. A liderança pastoral também vê.",
  },
};

export const STATUS_PEDIDO: Record<StatusPedido, { rotulo: string; classe: string }> = {
  aberto: { rotulo: "Em oração", classe: "bg-jt-blue/10 text-jt-blue dark:text-blue-300" },
  respondido: { rotulo: "Respondido", classe: "bg-jt-success/15 text-jt-success" },
  encerrado: { rotulo: "Encerrado", classe: "bg-jt-panel-2 text-jt-muted" },
};

export type MeuPedido = {
  id: string;
  categoria: string;
  texto: string;
  visibilidade: Visibilidade;
  anonimo: boolean;
  status: StatusPedido;
  testemunho: string | null;
  created_at: string;
  encerrado_em: string | null;
  orando: number;
};

export type PedidoVisivel = Omit<MeuPedido, "orando"> & {
  autor_nome: string | null;
  orando: number;
  eu_orando: boolean;
};

export const CHAVE_ORACAO = ["oracao"];

export function oracaoAusente(e: unknown): boolean {
  const codigo = (e as { code?: string } | null)?.code ?? "";
  return ["42P01", "PGRST205", "PGRST204", "PGRST202", "42883"].includes(codigo);
}

export const AVISO_MIGRACAO_ORACAO =
  "Os pedidos de oração ainda não existem no banco. Peça para aplicar a migração pedidos_oracao.";

export function useMeusPedidos() {
  return useQuery({
    queryKey: [...CHAVE_ORACAO, "meus"],
    queryFn: async (): Promise<MeuPedido[] | null> => {
      const { data, error } = await supabase.rpc("oracao_meus_pedidos");
      if (error) {
        if (oracaoAusente(error)) return null;
        throw error;
      }
      return (data ?? []) as MeuPedido[];
    },
  });
}

/** Pedidos que a conta pode ver (equipe de intercessão e liderança pastoral). */
export function usePedidosVisiveis(habilitado = true) {
  return useQuery({
    queryKey: [...CHAVE_ORACAO, "visiveis"],
    enabled: habilitado,
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    queryFn: async (): Promise<PedidoVisivel[] | null> => {
      const { data, error } = await supabase.rpc("oracao_listar", { _dias: 120 });
      if (error) {
        if (oracaoAusente(error)) return null;
        throw error;
      }
      return (data ?? []) as PedidoVisivel[];
    },
  });
}

export function usePedirOracao() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dados: {
      categoria: string;
      texto: string;
      visibilidade: Visibilidade;
      anonimo: boolean;
    }) => {
      const { error } = await supabase.rpc("oracao_pedir", {
        _categoria: dados.categoria,
        _texto: dados.texto,
        _visibilidade: dados.visibilidade,
        _anonimo: dados.anonimo,
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE_ORACAO }),
  });
}

export function useAtualizarPedido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dados: { id: string; status: StatusPedido; testemunho?: string }) => {
      const { error } = await supabase.rpc("oracao_atualizar", {
        _id: dados.id,
        _status: dados.status,
        _testemunho: dados.testemunho ?? "",
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE_ORACAO }),
  });
}

export function useExcluirPedido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("oracao_pedidos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE_ORACAO }),
  });
}

export function useOrar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dados: { id: string; orando: boolean }) => {
      const { error } = await supabase.rpc("oracao_orar", {
        _pedido_id: dados.id,
        _orando: dados.orando,
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE_ORACAO, "visiveis"] }),
  });
}

/** Há quanto tempo: "hoje", "ontem", "há 5 dias", "em 03/11". */
export function haQuanto(iso: string, agora = new Date()): string {
  const data = new Date(iso);
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(data)) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 30) return `há ${dias} dias`;
  return `em ${String(data.getDate()).padStart(2, "0")}/${String(data.getMonth() + 1).padStart(2, "0")}`;
}

/** Pedidos novos (últimos 14 dias, abertos) pelos quais a conta ainda não marcou "Estou orando". */
export function pedidosParaOrar(pedidos: PedidoVisivel[], agora = new Date()) {
  const limite = agora.getTime() - 14 * 86_400_000;
  return pedidos.filter(
    (p) => p.status === "aberto" && !p.eu_orando && new Date(p.created_at).getTime() >= limite,
  );
}
