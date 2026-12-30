import { useQuery } from "@tanstack/react-query";

import { carregarAnalytics, perfis, type Periodo } from "@/lib/analytics";

/** Dados do Analytics do período, já com o perfil de cada membro calculado. */
export function useAnalytics(periodo: Periodo, habilitado: boolean) {
  return useQuery({
    queryKey: ["analytics", periodo],
    enabled: habilitado,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const dados = await carregarAnalytics(periodo);
      return { ...dados, perfis: perfis(dados) };
    },
  });
}
