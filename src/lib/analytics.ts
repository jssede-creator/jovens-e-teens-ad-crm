import { supabase } from "@/integrations/supabase/client";
import type { AlertaAusencia } from "@/lib/alertas";
import { idadeEm, iso } from "@/lib/ebd";

/**
 * Analytics: cruza a participação de cada membro nas fontes do CRM.
 * O banco entrega uma lista única de participações (analytics_participacoes);
 * todos os indicadores das telas saem dos cálculos deste arquivo.
 */

export type Fonte = "ebd" | "evento" | "ensaio" | "papo" | "atividade";

/** Ordem fixa das fontes: a cor acompanha a fonte, nunca a posição no gráfico. */
export const ORDEM_FONTES: Fonte[] = ["ebd", "evento", "ensaio", "papo", "atividade"];

export const FONTES: Record<Fonte, { rotulo: string; cor: string }> = {
  ebd: { rotulo: "EBD", cor: "var(--jt-viz-1)" },
  evento: { rotulo: "Eventos", cor: "var(--jt-viz-2)" },
  ensaio: { rotulo: "Ensaios", cor: "var(--jt-viz-3)" },
  papo: { rotulo: "Papo reto", cor: "var(--jt-viz-4)" },
  atividade: { rotulo: "Atividades fixas", cor: "var(--jt-viz-5)" },
};

export type Participacao = {
  cadastro_id: string;
  fonte: Fonte;
  referencia: string;
  data: string;
  presente: boolean;
  /** Categoria do evento (só eventos e ensaios). Ausente antes da migração analytics_cuidado. */
  categoria?: string | null;
  /** Evento com taxa de inscrição. Ausente antes da migração analytics_cuidado. */
  pago?: boolean | null;
};

export type MembroAnalytics = {
  id: string;
  nome: string;
  congregacao: string;
  data_nascimento: string;
  data_cadastro: string;
  /** Os campos abaixo chegam com a migração analytics_cuidado. */
  telefone?: string | null;
  batizado_aguas?: boolean;
  batizado_espirito?: boolean;
  cargo?: string | null;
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
  /** Período anterior, do mesmo tamanho, para comparar. */
  anterior: { desde: string; ate: string; participacoes: Participacao[] };
};

/** Primeiro dia do período: o mês atual conta como um dos meses. */
export function inicioDoPeriodo(meses: number, hoje = new Date()): string {
  return iso(new Date(hoje.getFullYear(), hoje.getMonth() - (meses - 1), 1));
}

/** Erro amigável quando a migração do Analytics ainda não foi aplicada. */
export function erroAnalytics(e: unknown): string | null {
  const erro = e as { code?: string; message?: string } | null;
  if (erro?.code === "PGRST202" || erro?.code === "42883") {
    return "O Acompanhamento ainda não existe no banco. Peça para aplicar a migração analytics.";
  }
  if (erro?.code === "42501" && erro.message) return erro.message;
  return null;
}

/** Carrega o período e o anterior, do mesmo tamanho, em uma consulta só. */
export async function carregarAnalytics(meses: Periodo): Promise<DadosAnalytics> {
  const hoje = new Date();
  const desde = inicioDoPeriodo(meses, hoje);
  const desdeAnterior = inicioDoPeriodo(meses * 2, hoje);
  const [a, m, d] = desde.split("-").map(Number);
  const ateAnterior = iso(new Date(a!, m! - 1, d! - 1));
  const ate = iso(hoje);
  const [membros, participacoes] = await Promise.all([
    supabase.rpc("analytics_membros"),
    supabase.rpc("analytics_participacoes", { _desde: desdeAnterior, _ate: ate }),
  ]);
  if (membros.error) throw membros.error;
  if (participacoes.error) throw participacoes.error;
  const todas = ((participacoes.data ?? []) as Participacao[])
    .filter((p) => ORDEM_FONTES.includes(p.fonte))
    // O assunto do Papo reto é sigiloso; o banco já não manda, e a tela não mostra.
    .map((p) => (p.fonte === "papo" ? { ...p, referencia: "Conversa concluída" } : p));
  return {
    desde,
    ate,
    membros: (membros.data ?? []) as MembroAnalytics[],
    participacoes: todas.filter((p) => p.data >= desde),
    anterior: {
      desde: desdeAnterior,
      ate: ateAnterior,
      participacoes: todas.filter((p) => p.data < desde),
    },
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
    atividade: { presencas: 0, oportunidades: 0 },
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
      atividade: 0,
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

// ---------------------------------------------------------------------------
// Comparação com o período anterior

/** Data ISO como Date local (meia-noite). */
export function dataLocal(data: string): Date {
  const [a, m, d] = data.slice(0, 10).split("-").map(Number);
  return new Date(a!, m! - 1, d!);
}

/** Perfis do período anterior, avaliados no último dia dele. */
export function perfisAnteriores(dados: DadosAnalytics): PerfilPessoa[] {
  return perfis(
    {
      ...dados,
      desde: dados.anterior.desde,
      ate: dados.anterior.ate,
      participacoes: dados.anterior.participacoes,
    },
    dataLocal(dados.anterior.ate),
  );
}

export type Resumo = {
  total: number;
  ativos: number;
  presencas: number;
  oportunidades: number;
  comparecimento: number | null;
  afastados: number;
};

export function resumo(lista: PerfilPessoa[]): Resumo {
  const presencas = lista.reduce((s, p) => s + p.presencas, 0);
  const oportunidades = lista.reduce((s, p) => s + p.oportunidades, 0);
  return {
    total: lista.length,
    ativos: lista.filter((p) => p.presencas > 0).length,
    presencas,
    oportunidades,
    comparecimento: oportunidades ? Math.round((presencas / oportunidades) * 100) : null,
    afastados: lista.filter((p) => p.nivel === "afastado").length,
  };
}

/** Engajados no período anterior que agora estão ocasionais ou afastados. */
export function emQueda(atuais: PerfilPessoa[], anteriores: PerfilPessoa[]): PerfilPessoa[] {
  const antes = new Map(anteriores.map((p) => [p.membro.id, p.nivel]));
  return atuais.filter(
    (p) =>
      antes.get(p.membro.id) === "engajado" && (p.nivel === "ocasional" || p.nivel === "afastado"),
  );
}

// ---------------------------------------------------------------------------
// Integração de novos membros

export const REGRAS_INTEGRACAO = {
  /** Quem entra nesta janela de dias conta como novo membro. */
  diasNovo: 90,
  /** Prazo, a partir do cadastro, para a primeira presença. */
  diasPrazo: 30,
};

export type SituacaoIntegracao = "integrado" | "no_prazo" | "sem_participar";

export type NovoMembro = {
  membro: MembroAnalytics;
  situacao: SituacaoIntegracao;
  diasDesdeCadastro: number;
  primeira: string | null;
};

/** Novos membros e se tiveram presença nos primeiros 30 dias depois do cadastro. */
export function integracao(dados: DadosAnalytics, hoje = new Date()): NovoMembro[] {
  const todas = [...dados.anterior.participacoes, ...dados.participacoes];
  const primeira = new Map<string, string>();
  for (const p of todas) {
    if (!p.presente) continue;
    const atual = primeira.get(p.cadastro_id);
    if (!atual || p.data < atual) primeira.set(p.cadastro_id, p.data);
  }
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const saida: NovoMembro[] = [];
  for (const membro of dados.membros) {
    if (!membro.data_cadastro) continue;
    const cadastro = dataLocal(membro.data_cadastro);
    const dias = Math.round((base.getTime() - cadastro.getTime()) / 86_400_000);
    if (dias < 0 || dias > REGRAS_INTEGRACAO.diasNovo) continue;
    const limite = iso(
      new Date(
        cadastro.getFullYear(),
        cadastro.getMonth(),
        cadastro.getDate() + REGRAS_INTEGRACAO.diasPrazo,
      ),
    );
    const inicio = iso(cadastro);
    const datas = todas
      .filter((p) => p.cadastro_id === membro.id && p.presente && p.data >= inicio)
      .map((p) => p.data)
      .sort();
    const dentroDoPrazo = datas.find((d) => d <= limite) ?? null;
    const situacao: SituacaoIntegracao = dentroDoPrazo
      ? "integrado"
      : dias <= REGRAS_INTEGRACAO.diasPrazo
        ? "no_prazo"
        : "sem_participar";
    saida.push({
      membro,
      situacao,
      diasDesdeCadastro: dias,
      primeira: datas[0] ?? primeira.get(membro.id) ?? null,
    });
  }
  return saida.sort((a, b) => a.diasDesdeCadastro - b.diasDesdeCadastro);
}

// ---------------------------------------------------------------------------
// Eventos por categoria e gratuito × pago

export type LinhaComparecimento = {
  rotulo: string;
  presencas: number;
  oportunidades: number;
  taxa: number | null;
};

function linhas(mapa: Map<string, { presencas: number; oportunidades: number }>) {
  return [...mapa.entries()]
    .map(([rotulo, v]) => ({
      rotulo,
      ...v,
      taxa: v.oportunidades ? Math.round((v.presencas / v.oportunidades) * 100) : null,
    }))
    .sort((a, b) => b.oportunidades - a.oportunidades);
}

/**
 * Comparecimento nos eventos (inscritos que vieram), por categoria e por
 * gratuito × pago. Nulo enquanto a migração analytics_cuidado não foi aplicada.
 */
export function comparecimentoEventos(participacoes: Participacao[]): {
  categorias: LinhaComparecimento[];
  taxa: LinhaComparecimento[];
} | null {
  const eventos = participacoes.filter((p) => p.fonte === "evento" || p.fonte === "ensaio");
  if (eventos.length > 0 && eventos.every((p) => p.categoria === undefined)) return null;
  const categorias = new Map<string, { presencas: number; oportunidades: number }>();
  const taxa = new Map<string, { presencas: number; oportunidades: number }>([
    ["Gratuitos", { presencas: 0, oportunidades: 0 }],
    ["Pagos", { presencas: 0, oportunidades: 0 }],
  ]);
  for (const p of eventos) {
    const cat = categorias.get(p.categoria || "Sem categoria") ?? {
      presencas: 0,
      oportunidades: 0,
    };
    cat.oportunidades += 1;
    if (p.presente) cat.presencas += 1;
    categorias.set(p.categoria || "Sem categoria", cat);
    const t = taxa.get(p.pago ? "Pagos" : "Gratuitos")!;
    t.oportunidades += 1;
    if (p.presente) t.presencas += 1;
  }
  return {
    categorias: linhas(categorias),
    taxa: [...taxa.entries()].map(([rotulo, v]) => ({
      rotulo,
      ...v,
      taxa: v.oportunidades ? Math.round((v.presencas / v.oportunidades) * 100) : null,
    })),
  };
}

// ---------------------------------------------------------------------------
// Vida ministerial

/** Os dados ministeriais chegam com a migração analytics_cuidado. */
export function temVidaMinisterial(membros: MembroAnalytics[]): boolean {
  return membros.some((m) => m.batizado_aguas !== undefined);
}

export function rotuloBatismo(m: MembroAnalytics): string {
  return m.batizado_aguas ? "Batizados nas águas" : "Ainda não batizados";
}

export function rotuloCargo(m: MembroAnalytics): string {
  return m.cargo?.trim() || "Sem cargo";
}

// ---------------------------------------------------------------------------
// Aniversários

/** Dias até o próximo aniversário (0 = hoje). Nulo sem data de nascimento. */
export function diasAteAniversario(dataNascimento: string | null | undefined, hoje = new Date()) {
  if (!dataNascimento) return null;
  const [, m, d] = dataNascimento.slice(0, 10).split("-").map(Number);
  if (!m || !d) return null;
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  let alvo = new Date(hoje.getFullYear(), m - 1, d);
  if (alvo < base) alvo = new Date(hoje.getFullYear() + 1, m - 1, d);
  return Math.round((alvo.getTime() - base.getTime()) / 86_400_000);
}

export function rotuloAniversario(dias: number): string {
  if (dias === 0) return "Faz aniversário hoje";
  if (dias === 1) return "Faz aniversário amanhã";
  return `Faz aniversário em ${dias} dias`;
}

// ---------------------------------------------------------------------------
// Lista de cuidado

export type MotivoCuidado = "faltas" | "queda" | "novo" | "aniversario" | "afastado";

export const MOTIVOS_CUIDADO: Record<MotivoCuidado, { rotulo: string; descricao: string }> = {
  faltas: {
    rotulo: "Faltas seguidas",
    descricao: "Chegou ao limite de faltas seguidas na classe da EBD ou numa atividade fixa",
  },
  queda: {
    rotulo: "Deixou de participar",
    descricao: "Era engajado no período anterior e agora participa pouco ou nada",
  },
  novo: {
    rotulo: "Novo sem participar",
    descricao: `Cadastrado nos últimos ${REGRAS_INTEGRACAO.diasNovo} dias, sem presença em ${REGRAS_INTEGRACAO.diasPrazo} dias`,
  },
  aniversario: {
    rotulo: "Aniversário",
    descricao: "Faz aniversário nos próximos 14 dias e está afastado",
  },
  afastado: {
    rotulo: "Afastado",
    descricao: `Não participa há mais de ${REGRAS_NIVEL.diasAfastado} dias`,
  },
};

/** Ordem de prioridade dos motivos na lista. */
export const ORDEM_MOTIVOS: MotivoCuidado[] = [
  "faltas",
  "queda",
  "novo",
  "aniversario",
  "afastado",
];

export const REGRAS_CUIDADO = {
  /** Quem recebeu contato nesse intervalo sai da lista "Para contatar". */
  diasSemRepetir: 14,
  /** Janela de aniversário que vira motivo de contato. */
  diasAniversario: 14,
};

export const CANAIS_CONTATO = [
  { valor: "whatsapp", rotulo: "WhatsApp" },
  { valor: "ligacao", rotulo: "Ligação" },
  { valor: "pessoalmente", rotulo: "Pessoalmente" },
  { valor: "visita", rotulo: "Visita" },
  { valor: "outro", rotulo: "Outro" },
] as const;
export type CanalContato = (typeof CANAIS_CONTATO)[number]["valor"];

export type ContatoCuidado = {
  id: string;
  cadastro_id: string;
  motivo: string;
  canal: string;
  observacao: string | null;
  contatado_por_nome: string | null;
  created_at: string;
};

export type ItemCuidado = {
  perfil: PerfilPessoa;
  motivos: MotivoCuidado[];
  aniversarioEm: number | null;
  ultimoContato: ContatoCuidado | null;
  /** Alertas de ausência abertos da pessoa (EBD e, depois, atividades fixas). */
  alertas: AlertaAusencia[];
};

/** Quem precisa de contato, do motivo mais urgente para o menos urgente. */
export function listaDeCuidado(
  dados: DadosAnalytics,
  atuais: PerfilPessoa[],
  anteriores: PerfilPessoa[],
  contatos: ContatoCuidado[],
  hoje = new Date(),
  alertas: AlertaAusencia[] = [],
): ItemCuidado[] {
  const alertasPorPessoa = new Map<string, AlertaAusencia[]>();
  for (const a of alertas) {
    if (a.status !== "aberto") continue;
    alertasPorPessoa.set(a.cadastro_id, [...(alertasPorPessoa.get(a.cadastro_id) ?? []), a]);
  }
  const queda = new Set(emQueda(atuais, anteriores).map((p) => p.membro.id));
  const novos = new Set(
    integracao(dados, hoje)
      .filter((n) => n.situacao === "sem_participar")
      .map((n) => n.membro.id),
  );
  const ultimo = new Map<string, ContatoCuidado>();
  for (const c of contatos) {
    const atual = ultimo.get(c.cadastro_id);
    if (!atual || c.created_at > atual.created_at) ultimo.set(c.cadastro_id, c);
  }

  const itens: ItemCuidado[] = [];
  for (const perfil of atuais) {
    const id = perfil.membro.id;
    const motivos: MotivoCuidado[] = [];
    const afastado = perfil.nivel === "afastado";
    const aniversarioEm = diasAteAniversario(perfil.membro.data_nascimento, hoje);
    const alertasDaPessoa = alertasPorPessoa.get(id) ?? [];
    if (alertasDaPessoa.length > 0) motivos.push("faltas");
    if (queda.has(id)) motivos.push("queda");
    if (novos.has(id)) motivos.push("novo");
    if (
      (afastado || queda.has(id)) &&
      aniversarioEm != null &&
      aniversarioEm <= REGRAS_CUIDADO.diasAniversario
    ) {
      motivos.push("aniversario");
    }
    if (afastado && !queda.has(id)) motivos.push("afastado");
    if (motivos.length === 0) continue;
    itens.push({
      perfil,
      motivos,
      aniversarioEm,
      ultimoContato: ultimo.get(id) ?? null,
      alertas: alertasDaPessoa,
    });
  }

  const peso = (i: ItemCuidado) => Math.min(...i.motivos.map((m) => ORDEM_MOTIVOS.indexOf(m)));
  return itens.sort(
    (a, b) =>
      peso(a) - peso(b) ||
      (a.perfil.ultima ?? "").localeCompare(b.perfil.ultima ?? "") ||
      a.perfil.membro.nome.localeCompare(b.perfil.membro.nome),
  );
}

/** Contato feito há menos de 14 dias: a pessoa sai da lista por enquanto. */
export function contatadoHaPouco(item: ItemCuidado, hoje = new Date()): boolean {
  if (!item.ultimoContato) return false;
  // Alerta novo depois do contato traz a pessoa de volta para a lista.
  const contato = item.ultimoContato.created_at;
  if (item.alertas.some((a) => a.created_at > contato)) return false;
  const dias = (hoje.getTime() - new Date(item.ultimoContato.created_at).getTime()) / 86_400_000;
  return dias < REGRAS_CUIDADO.diasSemRepetir;
}

/** Primeira presença depois do contato, se houver: o retorno. */
export function retornoDepoisDoContato(
  contato: ContatoCuidado,
  participacoes: Participacao[],
): string | null {
  const dia = iso(new Date(contato.created_at));
  return (
    participacoes
      .filter((p) => p.cadastro_id === contato.cadastro_id && p.presente && p.data > dia)
      .map((p) => p.data)
      .sort()[0] ?? null
  );
}

/** Erro amigável quando a migração analytics_cuidado ainda não foi aplicada. */
export function erroCuidado(e: unknown): string | null {
  const erro = e as { code?: string; message?: string } | null;
  if (["PGRST202", "PGRST205", "42883", "42P01"].includes(erro?.code ?? "")) {
    return "A lista de cuidado ainda não existe no banco. Peça para aplicar a migração analytics_cuidado.";
  }
  if (erro?.code === "42501" && erro.message) return erro.message;
  return null;
}

/**
 * Contatos desde a data. A função do banco esconde a observação de quem não
 * tem "Ver anotações pastorais"; antes da migração, lê a tabela direto.
 */
export async function carregarContatos(desde: string): Promise<ContatoCuidado[]> {
  const viaFuncao = await supabase.rpc("cuidado_listar_contatos", { _desde: desde });
  if (!viaFuncao.error) return viaFuncao.data ?? [];
  if (viaFuncao.error.code !== "PGRST202" && viaFuncao.error.code !== "42883") {
    throw viaFuncao.error;
  }
  const { data, error } = await supabase
    .from("cuidado_contatos")
    .select("id, cadastro_id, motivo, canal, observacao, contatado_por_nome, created_at")
    .gte("created_at", desde)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function registrarContato(dados: {
  cadastroId: string;
  motivo: string;
  canal: CanalContato;
  observacao: string;
}) {
  const { error } = await supabase.rpc("cuidado_registrar_contato", {
    _cadastro_id: dados.cadastroId,
    _motivo: dados.motivo,
    _canal: dados.canal,
    _observacao: dados.observacao,
  });
  if (error) throw error;
}

/** Link do WhatsApp para o telefone do cadastro (assume Brasil sem DDI). */
export function linkWhatsApp(telefone: string | null | undefined): string | null {
  const digitos = (telefone ?? "").replace(/[^0-9]/g, "");
  if (digitos.length < 10) return null;
  const numero = digitos.length <= 11 ? `55${digitos}` : digitos;
  return `https://wa.me/${numero}`;
}
