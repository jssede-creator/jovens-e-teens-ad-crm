import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

/**
 * Alerta pastoral de ausência. O banco cria o alerta sozinho quando a chamada
 * é salva e a pessoa chega ao limite de faltas seguidas; aqui só lemos,
 * marcamos como visto e resolvemos.
 */

export type AlertaAusencia = {
  id: string;
  cadastro_id: string;
  cadastro_nome: string;
  origem: "ebd" | "atividade";
  referencia_id: string;
  referencia_nome: string;
  papel: string;
  faltas: number;
  limite: number;
  desde: string | null;
  ultima_falta: string | null;
  status: "aberto" | "resolvido";
  resolvido_motivo: string | null;
  resolvido_em: string | null;
  resolvido_por_nome: string | null;
  created_at: string;
};

export const MOTIVOS_RESOLUCAO: Record<string, string> = {
  voltou: "Voltou a participar",
  contato: "Contato registrado",
  saiu: "Saiu da classe",
  ajustado: "Chamada corrigida",
  manual: "Resolvido pela liderança",
};

export const CHAVE_ALERTAS = ["alertas-ausencia"];

/** Onde a pessoa faltou, em texto: "EBD · Classe Jovens". */
export function rotuloOrigem(a: Pick<AlertaAusencia, "origem" | "referencia_nome">): string {
  return a.origem === "ebd" ? `EBD · ${a.referencia_nome}` : a.referencia_nome;
}

export function rotuloAlerta(a: Pick<AlertaAusencia, "faltas" | "papel">): string {
  const quem =
    a.papel === "professor" ? " (professor)" : a.papel === "responsavel" ? " (responsável)" : "";
  return `${a.faltas} faltas seguidas${quem}`;
}

/** Nulo quando a migração dos alertas ainda não foi aplicada. */
async function carregarAlertas(): Promise<{
  alertas: AlertaAusencia[];
  lidos: Set<string>;
} | null> {
  const desde = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [alertas, lidos] = await Promise.all([
    supabase
      .from("alertas_ausencia")
      .select(
        "id, cadastro_id, cadastro_nome, origem, referencia_id, referencia_nome, papel, faltas, limite, desde, ultima_falta, status, resolvido_motivo, resolvido_em, resolvido_por_nome, created_at",
      )
      .or(`status.eq.aberto,resolvido_em.gte.${desde}`)
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("alerta_leituras").select("alerta_id"),
  ]);
  const ausente = (e: { code?: string } | null) =>
    e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST204";
  if (ausente(alertas.error) || ausente(lidos.error)) return null;
  if (alertas.error) throw alertas.error;
  if (lidos.error) throw lidos.error;
  return {
    alertas: (alertas.data ?? []) as AlertaAusencia[],
    lidos: new Set((lidos.data ?? []).map((l) => l.alerta_id)),
  };
}

/** Alertas que a conta pode ver (o banco filtra: professores e liderança). */
export function useAlertas(habilitado = true) {
  return useQuery({
    queryKey: CHAVE_ALERTAS,
    enabled: habilitado,
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    queryFn: carregarAlertas,
  });
}

export function useMarcarAlertasLidos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return;
      const { error } = await supabase.from("alerta_leituras").upsert(
        ids.map((alerta_id) => ({ alerta_id })),
        { onConflict: "alerta_id,user_id", ignoreDuplicates: true },
      );
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE_ALERTAS }),
  });
}

export function useResolverAlerta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("alerta_resolver", {
        _alerta_id: id,
        _motivo: "manual",
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE_ALERTAS }),
  });
}
