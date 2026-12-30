import { supabase } from "@/integrations/supabase/client";
import { idadeEm, iso } from "@/lib/ebd";

/**
 * Analytics: cruza a participação de cada membro nas fontes do CRM.
 * O banco entrega uma lista única de participações (analytics_participacoes);
 * todos os indicadores das telas saem dos cálculos deste arquivo.
 */

export type Fonte = "ebd" | "evento" | "ensaio" | "papo";

/** Ordem fixa das fontes: a cor acompanha a fonte, nunca a posição no gráfico. */
export const ORDEM_FONTES: Fonte[] = ["ebd", "evento", "ensaio", "papo"];

export const FONTES: Record<Fonte, { rotulo: string; cor: string }> = {
  ebd: { rotulo: "EBD", cor: "var(--jt-viz-1)" },
  evento: { rotulo: "Eventos", cor: "var(--jt-viz-2)" },
  ensaio: { rotulo: "Ensaios", cor: "var(--jt-viz-3)" },
  papo: { rotulo: "Papo reto", cor: "var(--jt-viz-4)" },
};

export type Participacao = {
  cadastro_id: string;
  fonte: Fonte;
  referencia: string;
  data: string;
  presente: boolean;
};

export type MembroAnalytics = {
  id: string;
  nome: string;
  congregacao: string;
  data_nascimento: string;
  data_cadastro: string;
};

export type Nivel = "engajado" | "ocasional" | "afastado" | "sem_registro";

/** Regras dos níveis, em dias e porcentagem. */
export const REGRAS_NIVEL = {
  /** Engajado: participou nos últimos 30 dias e foi a pelo menos 60% do que podia. */
  diasEngajado: 30,
  taxaEngajado: 60,
  /** Ocasional: participou nos últimos 60 dias. Depois disso, afastado. */
  diasAfastado: 60,
};

export const NIVEIS: Record<Nivel, { rotulo: string; descricao: string; classe: string }> = {
  engajado: {
    rotulo: "Engajado",
    descricao: `Participou nos últimos ${REGRAS_NIVEL.diasEngajado} dias e foi a ${REGRAS_NIVEL.taxaEngajado}% ou mais do que podia`,
    classe: "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300",
  },
  ocasional: {
    rotulo: "Ocasional",
    descricao: `Participou nos últimos ${REGRAS_NIVEL.diasAfastado} dias`,
    classe: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
  },
  afastado: {
    rotulo: "Afastado",
    descricao: `Tinha atividade no período, mas não participa há mais de ${REGRAS_NIVEL.diasAfastado} dias`,
    classe: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  },
  sem_registro: {
    rotulo: "Sem registro",
    descricao: "Nenhuma chamada, inscrição ou conversa no período",
    classe: "bg-jt-panel-2 text-jt-muted",
  },
};

export const ORDEM_NIVEIS: Nivel[] = ["engajado", "ocasional", "afastado", "sem_registro"];

export const PERIODOS = [3, 6, 12] as const;
export type Periodo = (typeof PERIODOS)[number];

export const FAIXAS_ETARIAS = [
  { rotulo: "Até 11 anos", min: 0, max: 11 },
  { rotulo: "Teens (12 a 17)", min: 12, max: 17 },
  { rotulo: "Jovens (18 a 29)", min: 18, max: 29 },
  { rotulo: "30 anos ou mais", min: 30, max: 200 },
];

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export type ContagemFonte = { presencas: number; oportunidades: number };

export type PerfilPessoa = {
  membro: MembroAnalytics;
  presencas: number;
  oportunidades: number;
  /** Presenças sobre oportunidades; nulo sem oportunidades. */
  taxa: number | null;
  ultima: string | null;
  porFonte: Record<Fonte, ContagemFonte>;
  nivel: Nivel;
  participacoes: Participacao[];
};

export type DadosAnalytics = {
  desde: string;
  ate: string;
  membros: MembroAnalytics[];
  participacoes: Participacao[];
};

/** Primeiro dia do período: o mês atual conta como um dos meses. */
export function inicioDoPeriodo(meses: number, hoje = new Date()): string {
  return iso(new Date(hoje.getFullYear(), hoje.getMonth() - (meses - 1), 1));
}

/** Erro amigável quando a migração do Analytics ainda não foi aplicada. */
export function erroAnalytics(e: unknown): string | null {
  const erro = e as { code?: string; message?: string } | null;
  if (erro?.code === "PGRST202" || erro?.code === "42883") {
    return "O Analytics ainda não existe no banco. Peça para aplicar a migração analytics.";
  }
  if (erro?.code === "42501" && erro.message) return erro.message;
  return null;
}

export async function carregarAnalytics(meses: Periodo): Promise<DadosAnalytics> {
  const desde = inicioDoPeriodo(meses);
  const ate = iso(new Date());
  const [membros, participacoes] = await Promise.all([
    supabase.rpc("analytics_membros"),
    supabase.rpc("analytics_participacoes", { _desde: desde, _ate: ate }),
  ]);
  if (membros.error) throw membros.error;
  if (participacoes.error) throw participacoes.error;
  return {
    desde,
    ate,
    membros: (membros.data ?? []) as MembroAnalytics[],
    participacoes: ((participacoes.data ?? []) as Participacao[]).filter((p) =>
      ORDEM_FONTES.includes(p.fonte),
    ),
  };
}

function diasDesde(data: string, hoje: Date): number {
  const [a, m, d] = data.split("-").map(Number);
  const alvo = new Date(a!, m! - 1, d!);
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((base.getTime() - alvo.getTime()) / 86_400_000);
}

function contagemVazia(): Record<Fonte, ContagemFonte> {
  return {
    ebd: { presencas: 0, oportunidades: 0 },
    evento: { presencas: 0, oportunidades: 0 },
    ensaio: { presencas: 0, oportunidades: 0 },
    papo: { presencas: 0, oportunidades: 0 },
  };
}

/** Nível de engajamento a partir das participações do período. */
export function nivelDe(
  oportunidades: number,
  taxa: number | null,
  ultima: string | null,
  hoje = new Date(),
): Nivel {
  if (oportunidades === 0) return "sem_registro";
  if (!ultima) return "afastado";
  const dias = diasDesde(ultima, hoje);
  if (dias <= REGRAS_NIVEL.diasEngajado && (taxa ?? 0) >= REGRAS_NIVEL.taxaEngajado) {
    return "engajado";
  }
  if (dias <= REGRAS_NIVEL.diasAfastado) return "ocasional";
  return "afastado";
}

/** Um perfil por membro, com contagens por fonte, taxa, última participação e nível. */
export function perfis(dados: DadosAnalytics, hoje = new Date()): PerfilPessoa[] {
  const porPessoa = new Map<string, Participacao[]>();
  for (const p of dados.participacoes) {
    const lista = porPessoa.get(p.cadastro_id) ?? [];
    lista.push(p);
    porPessoa.set(p.cadastro_id, lista);
  }

  return dados.membros.map((membro) => {
    const participacoes = (porPessoa.get(membro.id) ?? []).sort((a, b) =>
      b.data.localeCompare(a.data),
    );
    const porFonte = contagemVazia();
    for (const p of participacoes) {
      porFonte[p.fonte].oportunidades += 1;
      if (p.presente) porFonte[p.fonte].presencas += 1;
    }
    const presencas = participacoes.filter((p) => p.presente).length;
    const oportunidades = participacoes.length;
    const taxa = oportunidades ? Math.round((presencas / oportunidades) * 100) : null;
    const ultima = participacoes.find((p) => p.presente)?.data ?? null;
    return {
      membro,
      presencas,
      oportunidades,
      taxa,
      ultima,
      porFonte,
      nivel: nivelDe(oportunidades, taxa, ultima, hoje),
      participacoes,
    };
  });
}

export type PontoMensal = { mes: string; rotulo: string } & Record<Fonte, number>;

/** Presenças por mês e por fonte, cobrindo o período inteiro (meses sem nada ficam em zero). */
export function presencasPorMes(
  participacoes: Participacao[],
  desde: string,
  hoje = new Date(),
): PontoMensal[] {
  const [a, m] = desde.split("-").map(Number);
  const pontos: PontoMensal[] = [];
  for (
    let d = new Date(a!, m! - 1, 1);
    d <= hoje;
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
  ) {
    const mes = iso(d).slice(0, 7);
    pontos.push({
      mes,
      rotulo: `${MESES[d.getMonth()]}${d.getMonth() === 0 ? ` ${String(d.getFullYear()).slice(2)}` : ""}`,
      ebd: 0,
      evento: 0,
      ensaio: 0,
      papo: 0,
    });
  }
  const indice = new Map(pontos.map((p, i) => [p.mes, i]));
  for (const p of participacoes) {
    if (!p.presente) continue;
    const i = indice.get(p.data.slice(0, 7));
    if (i != null) pontos[i]![p.fonte] += 1;
  }
  return pontos;
}

export function faixaEtaria(dataNascimento: string, hoje = new Date()): string | null {
  const idade = idadeEm(dataNascimento, hoje);
  if (idade == null) return null;
  return FAIXAS_ETARIAS.find((f) => idade >= f.min && idade <= f.max)?.rotulo ?? null;
}

/** Quantos membros de cada grupo participaram (pelo menos uma presença) no período. */
export function ativosPorGrupo(
  lista: PerfilPessoa[],
  grupo: (p: PerfilPessoa) => string | null,
  ordem?: string[],
): { rotulo: string; ativos: number; total: number }[] {
  const mapa = new Map<string, { ativos: number; total: number }>();
  for (const rotulo of ordem ?? []) mapa.set(rotulo, { ativos: 0, total: 0 });
  for (const p of lista) {
    const chave = grupo(p);
    if (!chave) continue;
    const atual = mapa.get(chave) ?? { ativos: 0, total: 0 };
    atual.total += 1;
    if (p.presencas > 0) atual.ativos += 1;
    mapa.set(chave, atual);
  }
  const saida = [...mapa.entries()].map(([rotulo, v]) => ({ rotulo, ...v }));
  return ordem ? saida : saida.sort((a, b) => b.total - a.total);
}
