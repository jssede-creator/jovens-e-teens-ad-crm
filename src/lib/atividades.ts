import { supabase } from "@/integrations/supabase/client";
import { iso } from "@/lib/ebd";

/**
 * Atividades fixas: o "evento que se repete" de cada congregação (oração,
 * ensaio, célula). Cada uma tem tipo, dia e horário, responsáveis e
 * integrantes; a chamada de cada encontro alimenta o alerta de faltas
 * seguidas e o Acompanhamento.
 */

export const DIAS_SEMANA = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const;

/** Horários de 30 em 30 minutos, das 05h às 23h30 (oração da madrugada e da noite). */
export const HORARIOS_ATIVIDADE = Array.from({ length: 38 }, (_, i) => {
  const minutos = 5 * 60 + i * 30;
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
});

export type TipoAtividade = {
  id: string;
  nome: string;
  faltas_para_alerta: number;
  ativo: boolean;
};

export type Atividade = {
  id: string;
  tipo_id: string;
  nome: string;
  congregacao_id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fim: string;
  local: string | null;
  descricao: string | null;
  faltas_para_alerta: number | null;
  ativa: boolean;
};

export type Pessoa = { cadastroId: string; nome: string };

export type AtividadeCompleta = Atividade & {
  tipo: string;
  congregacao: string;
  /** Faltas seguidas que geram alerta: o da atividade ou o padrão do tipo. */
  limite: number;
  responsaveis: Pessoa[];
  integrantes: Pessoa[];
};

/** Erro amigável quando a migração das atividades ainda não foi aplicada. */
export function atividadesAusentes(e: unknown): boolean {
  const codigo = (e as { code?: string } | null)?.code;
  return codigo === "42P01" || codigo === "PGRST205" || codigo === "PGRST204";
}

export const AVISO_MIGRACAO_ATIVIDADES =
  "As atividades fixas ainda não existem no banco. Peça para aplicar a migração atividades_fixas.";

export function horarioDe(a: Pick<Atividade, "dia_semana" | "hora_inicio" | "hora_fim">) {
  return `${DIAS_SEMANA[a.dia_semana] ?? "—"}, ${a.hora_inicio.slice(0, 5)} às ${a.hora_fim.slice(0, 5)}`;
}

/** Data do encontro mais recente até hoje (hoje, se for o dia da atividade). */
export function ultimoEncontro(diaSemana: number, hoje = new Date()): string {
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const recuo = (base.getDay() - diaSemana + 7) % 7;
  return iso(new Date(base.getFullYear(), base.getMonth(), base.getDate() - recuo));
}

/** Datas dos encontros entre duas datas ISO (inclusive), para o calendário. */
export function encontrosEntre(diaSemana: number, desde: string, ate: string): string[] {
  const [a, m, d] = desde.split("-").map(Number);
  let atual = new Date(a!, m! - 1, d!);
  atual = new Date(
    atual.getFullYear(),
    atual.getMonth(),
    atual.getDate() + ((diaSemana - atual.getDay() + 7) % 7),
  );
  const datas: string[] = [];
  while (iso(atual) <= ate) {
    datas.push(iso(atual));
    atual = new Date(atual.getFullYear(), atual.getMonth(), atual.getDate() + 7);
  }
  return datas;
}

const nomeDe = (c: unknown) => (c as { nome_completo: string } | null)?.nome_completo ?? "—";
const porNome = (a: Pessoa, b: Pessoa) => a.nome.localeCompare(b.nome, "pt-BR");

/** Atividades que a conta pode ver, com tipo, congregação, responsáveis e integrantes. */
export async function carregarAtividades(): Promise<{
  atividades: AtividadeCompleta[];
  tipos: TipoAtividade[];
  congregacoes: { id: string; nome: string }[];
}> {
  const [atividades, tipos, congregacoes, responsaveis, integrantes] = await Promise.all([
    supabase
      .from("atividades")
      .select(
        "id, tipo_id, nome, congregacao_id, dia_semana, hora_inicio, hora_fim, local, descricao, faltas_para_alerta, ativa",
      )
      .order("dia_semana")
      .order("hora_inicio"),
    supabase.from("atividade_tipos").select("id, nome, faltas_para_alerta, ativo").order("nome"),
    supabase.from("congregacoes").select("id, nome").order("nome"),
    supabase
      .from("atividade_responsaveis")
      .select("atividade_id, cadastro_id, cadastros(nome_completo)"),
    supabase
      .from("atividade_integrantes")
      .select("atividade_id, cadastro_id, cadastros(nome_completo)"),
  ]);
  for (const r of [atividades, tipos, congregacoes, responsaveis, integrantes]) {
    if (r.error) throw r.error;
  }
  const listaTipos = (tipos.data ?? []) as TipoAtividade[];
  const tipoPorId = new Map(listaTipos.map((t) => [t.id, t]));
  const congregacaoPorId = new Map((congregacoes.data ?? []).map((c) => [c.id, c.nome]));
  const agrupar = (linhas: { atividade_id: string; cadastro_id: string; cadastros: unknown }[]) => {
    const mapa = new Map<string, Pessoa[]>();
    for (const l of linhas) {
      const lista = mapa.get(l.atividade_id) ?? [];
      lista.push({ cadastroId: l.cadastro_id, nome: nomeDe(l.cadastros) });
      mapa.set(l.atividade_id, lista);
    }
    return mapa;
  };
  const resp = agrupar(responsaveis.data ?? []);
  const integ = agrupar(integrantes.data ?? []);

  return {
    tipos: listaTipos,
    congregacoes: congregacoes.data ?? [],
    atividades: ((atividades.data ?? []) as Atividade[]).map((a) => {
      const tipo = tipoPorId.get(a.tipo_id);
      return {
        ...a,
        tipo: tipo?.nome ?? "—",
        congregacao: congregacaoPorId.get(a.congregacao_id) ?? "—",
        limite: a.faltas_para_alerta ?? tipo?.faltas_para_alerta ?? 3,
        responsaveis: (resp.get(a.id) ?? []).sort(porNome),
        integrantes: (integ.get(a.id) ?? []).sort(porNome),
      };
    }),
  };
}

export type Encontro = { id: string; data: string; observacao: string | null };
export type PresencaAtividade = {
  encontro_id: string;
  cadastro_id: string;
  data: string;
  presente: boolean;
  papel: string;
};

export async function carregarChamadas(atividadeId: string): Promise<{
  encontros: Encontro[];
  presencas: PresencaAtividade[];
}> {
  const [encontros, presencas] = await Promise.all([
    supabase
      .from("atividade_encontros")
      .select("id, data, observacao")
      .eq("atividade_id", atividadeId)
      .order("data", { ascending: false }),
    supabase
      .from("atividade_presencas")
      .select("encontro_id, cadastro_id, data, presente, papel")
      .eq("atividade_id", atividadeId),
  ]);
  if (encontros.error) throw encontros.error;
  if (presencas.error) throw presencas.error;
  return { encontros: encontros.data ?? [], presencas: presencas.data ?? [] };
}

export async function salvarChamada(dados: {
  atividadeId: string;
  data: string;
  presencas: Record<string, boolean>;
  observacao: string;
}) {
  const { error } = await supabase.rpc("atividade_salvar_chamada", {
    _atividade_id: dados.atividadeId,
    _data: dados.data,
    _presencas: Object.entries(dados.presencas).map(([cadastro_id, presente]) => ({
      cadastro_id,
      presente,
    })),
    _observacao: dados.observacao,
  });
  if (error) throw error;
}

export const CHAVE_ATIVIDADES = ["atividades"];
