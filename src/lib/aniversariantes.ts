import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { hojeISO } from "@/lib/ebd";

/**
 * Aniversariantes dos próximos dias que a conta pode ver. O banco decide quem:
 * quem tem "Ver membros" vê todos; professores veem os alunos das classes e
 * responsáveis os integrantes das atividades.
 */
export type Aniversariante = {
  cadastro_id: string;
  nome: string;
  nascimento: string;
  proximo: string;
  dias: number;
  idade: number;
  congregacao: string;
  telefone: string | null;
  vinculo: string | null;
};

export const CHAVE_ANIVERSARIANTES = ["aniversariantes"];
export const DIAS_ANIVERSARIANTES = 7;

/** Nulo quando a migração ainda não foi aplicada. */
async function carregarAniversariantes(): Promise<Aniversariante[] | null> {
  const { data, error } = await supabase.rpc("aniversariantes_proximos", {
    _dias: DIAS_ANIVERSARIANTES,
  });
  if (error) {
    if (["PGRST202", "42883", "42P01", "PGRST205"].includes(error.code ?? "")) return null;
    throw error;
  }
  return (data ?? []) as Aniversariante[];
}

export function useAniversariantes(habilitado = true) {
  return useQuery({
    queryKey: CHAVE_ANIVERSARIANTES,
    enabled: habilitado,
    staleTime: 10 * 60 * 1000,
    refetchInterval: 30 * 60 * 1000,
    queryFn: carregarAniversariantes,
  });
}

/** "Hoje", "Amanhã" ou "Sábado, 03/01". */
export function quandoAniversario(a: Pick<Aniversariante, "dias" | "proximo">): string {
  if (a.dias === 0) return "Hoje";
  if (a.dias === 1) return "Amanhã";
  const [ano, mes, dia] = a.proximo.split("-").map(Number);
  const data = new Date(ano ?? 2000, (mes ?? 1) - 1, dia ?? 1);
  const semana = data.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}`;
}

// O sino avisa dos aniversários de hoje uma vez por dia: guardamos no
// navegador o dia em que o aviso foi visto.
const CHAVE_VISTO = "jt-aniversarios-vistos";

export function aniversariosVistosHoje(): boolean {
  try {
    return localStorage.getItem(CHAVE_VISTO) === hojeISO();
  } catch {
    return false;
  }
}

export function marcarAniversariosVistos() {
  try {
    localStorage.setItem(CHAVE_VISTO, hojeISO());
  } catch {
    // Navegação privada: o aviso só volta a aparecer.
  }
}
