import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { encontrosEntre } from "@/lib/atividades";
import { iso } from "@/lib/ebd";
import { localDoEvento } from "@/lib/eventos";
import { podeVer } from "@/lib/nav";

/**
 * Agenda do CRM: tudo o que tem data e hora (escalas, eventos, aulas,
 * atividades fixas, papos retos e horários abertos), no formato único que o
 * Calendário e a tela inicial usam. Cada tipo tem uma cor própria, a mesma
 * nas duas telas.
 */

export type TipoAgenda = "escala" | "evento" | "aula" | "atividade" | "papo" | "horario";

export type RotaAgenda =
  | "/perfil/escalas"
  | "/eventos/painel"
  | "/ebd/painel"
  | "/papo-reto/meus-agendamentos"
  | "/papo-reto/agendar";

export type Compromisso = {
  id: string;
  tipo: TipoAgenda;
  titulo: string;
  detalhe: string;
  data: string;
  /** "HH:MM:SS" ou "HH:MM". */
  inicio: string;
  fim: string;
  /** Situação curta, mostrada como selo (ex.: "Confirmado"). */
  selo?: string;
  rota?: RotaAgenda;
  atividadeId?: string;
};

/**
 * Cores por tipo, em tons claros com texto escuro (e o inverso no tema
 * escuro). `ponto` é a cor cheia, usada em bolinhas e na borda do bloco.
 */
export const TIPOS_AGENDA: Record<
  TipoAgenda,
  { rotulo: string; plural: string; bloco: string; ponto: string; texto: string }
> = {
  escala: {
    rotulo: "Minha escala",
    plural: "Minhas escalas",
    bloco:
      "bg-violet-100 border-violet-400 text-violet-950 dark:bg-violet-500/20 dark:border-violet-400 dark:text-violet-50",
    ponto: "bg-violet-500",
    texto: "text-violet-700 dark:text-violet-300",
  },
  evento: {
    rotulo: "Evento",
    plural: "Eventos",
    bloco:
      "bg-amber-100 border-amber-400 text-amber-950 dark:bg-amber-500/20 dark:border-amber-400 dark:text-amber-50",
    ponto: "bg-amber-500",
    texto: "text-amber-700 dark:text-amber-300",
  },
  aula: {
    rotulo: "Aula da EBD",
    plural: "Aulas da EBD",
    bloco:
      "bg-sky-100 border-sky-400 text-sky-950 dark:bg-sky-500/20 dark:border-sky-400 dark:text-sky-50",
    ponto: "bg-sky-500",
    texto: "text-sky-700 dark:text-sky-300",
  },
  atividade: {
    rotulo: "Atividade fixa",
    plural: "Atividades fixas",
    bloco:
      "bg-rose-100 border-rose-400 text-rose-950 dark:bg-rose-500/20 dark:border-rose-400 dark:text-rose-50",
    ponto: "bg-rose-500",
    texto: "text-rose-700 dark:text-rose-300",
  },
  papo: {
    rotulo: "Papo reto",
    plural: "Papos retos",
    bloco:
      "bg-indigo-100 border-indigo-400 text-indigo-950 dark:bg-indigo-500/20 dark:border-indigo-400 dark:text-indigo-50",
    ponto: "bg-indigo-500",
    texto: "text-indigo-700 dark:text-indigo-300",
  },
  horario: {
    rotulo: "Horário aberto",
    plural: "Horários abertos",
    bloco:
      "border-dashed bg-emerald-50 border-emerald-400 text-emerald-950 dark:bg-emerald-500/10 dark:border-emerald-400 dark:text-emerald-50",
    ponto: "bg-emerald-500",
    texto: "text-emerald-700 dark:text-emerald-300",
  },
};

export const ORDEM_TIPOS: TipoAgenda[] = [
  "escala",
  "evento",
  "aula",
  "atividade",
  "papo",
  "horario",
];

/** Minutos desde a meia-noite de "HH:MM[:SS]". */
export function minutos(horaTexto: string | null | undefined): number {
  const [h, m] = (horaTexto ?? "00:00").split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function horaCurta(horaTexto: string | null | undefined): string {
  return (horaTexto ?? "").slice(0, 5);
}

type Acesso = Parameters<typeof podeVer>[1];

/** Quais tipos a conta pode ver (escalas: sempre, as próprias). */
export function tiposPermitidos(acesso: Acesso) {
  return {
    eventos: podeVer({ tipo: "modulo", modulo: "eventos" }, acesso),
    ebd: podeVer({ tipo: "modulo", modulo: "ebd" }, acesso),
    papo: podeVer({ tipo: "modulo", modulo: "papo_reto" }, acesso),
    atividades: podeVer({ tipo: "modulo", modulo: "atividades" }, acesso),
  };
}

async function carregarAgenda(v: ReturnType<typeof tiposPermitidos>): Promise<Compromisso[]> {
  const lista: Compromisso[] = [];

  if (v.eventos) {
    const { data, error } = await supabase
      .from("eventos")
      .select("id, titulo, categoria, local, data, hora_inicio, hora_fim, status")
      .neq("status", "cancelado");
    if (error) throw error;
    for (const e of data ?? []) {
      lista.push({
        id: `evento-${e.id}`,
        tipo: "evento",
        titulo: e.titulo,
        detalhe: `${e.categoria} · ${localDoEvento(e.local)}`,
        data: e.data,
        inicio: e.hora_inicio,
        fim: e.hora_fim,
        rota: "/eventos/painel",
      });
    }
  }

  if (v.ebd) {
    const [aulas, turmas] = await Promise.all([
      supabase.from("ebd_aulas").select("id, turma_id, nome, data, hora_inicio, hora_fim"),
      supabase.from("ebd_turmas").select("id, nome"),
    ]);
    if (aulas.error) throw aulas.error;
    if (turmas.error) throw turmas.error;
    const nomeTurma = new Map((turmas.data ?? []).map((t) => [t.id, t.nome]));
    for (const a of aulas.data ?? []) {
      lista.push({
        id: `aula-${a.id}`,
        tipo: "aula",
        titulo: a.nome,
        detalhe: nomeTurma.get(a.turma_id) ?? "EBD",
        data: a.data,
        inicio: a.hora_inicio,
        fim: a.hora_fim,
        rota: "/ebd/painel",
      });
    }
  }

  // Atividades fixas: um encontro por semana, de 3 meses atrás a 6 meses à frente.
  if (v.atividades) {
    const [atividades, tipos] = await Promise.all([
      supabase
        .from("atividades")
        .select("id, nome, tipo_id, dia_semana, hora_inicio, hora_fim, local")
        .eq("ativa", true),
      supabase.from("atividade_tipos").select("id, nome"),
    ]);
    // Antes da migração das atividades, a agenda segue sem elas.
    if (!atividades.error && !tipos.error) {
      const nomeTipo = new Map((tipos.data ?? []).map((t) => [t.id, t.nome]));
      const agora = new Date();
      const desde = iso(new Date(agora.getFullYear(), agora.getMonth() - 3, 1));
      const ate = iso(new Date(agora.getFullYear(), agora.getMonth() + 7, 0));
      for (const a of atividades.data ?? []) {
        for (const data of encontrosEntre(a.dia_semana, desde, ate)) {
          lista.push({
            id: `atividade-${a.id}-${data}`,
            tipo: "atividade",
            titulo: a.nome,
            detalhe: [nomeTipo.get(a.tipo_id), a.local].filter(Boolean).join(" · "),
            data,
            inicio: a.hora_inicio,
            fim: a.hora_fim,
            atividadeId: a.id,
          });
        }
      }
    }
  }

  // Minhas escalas: qualquer conta vê onde ela mesma está escalada.
  const { data: escalas, error: erroEscalas } = await supabase.rpc("minhas_escalas", {});
  if (!erroEscalas) {
    for (const e of escalas ?? []) {
      lista.push({
        id: `escala-${e.id}`,
        tipo: "escala",
        titulo: `${e.funcao}${e.detalhe ? ` (${e.detalhe})` : ""}`,
        detalhe: e.atividade,
        data: e.data,
        inicio: e.hora_inicio,
        fim: e.hora_fim,
        selo:
          e.status === "confirmado"
            ? "Confirmado"
            : e.status === "recusado"
              ? "Não vou"
              : "Falta confirmar",
        rota: "/perfil/escalas",
      });
    }
  }

  if (v.papo) {
    const [agendamentos, horarios] = await Promise.all([
      supabase
        .from("papo_reto_agendamentos")
        .select("id, assunto, solicitante_nome, data, hora_inicio, hora_fim, status")
        .neq("status", "recusado"),
      supabase.from("papo_reto_horarios").select("id, data, hora_inicio, hora_fim"),
    ]);
    if (agendamentos.error) throw agendamentos.error;
    if (horarios.error) throw horarios.error;

    for (const p of agendamentos.data ?? []) {
      lista.push({
        id: `papo-${p.id}`,
        tipo: "papo",
        titulo: p.assunto,
        detalhe: p.solicitante_nome,
        data: p.data,
        inicio: p.hora_inicio,
        fim: p.hora_fim,
        selo: p.status === "confirmado" ? "Confirmado" : p.status === "pendente" ? "Pendente" : "",
        rota: "/papo-reto/meus-agendamentos",
      });
    }
    const ocupados = new Set((agendamentos.data ?? []).map((p) => `${p.data}${p.hora_inicio}`));
    for (const h of horarios.data ?? []) {
      if (ocupados.has(`${h.data}${h.hora_inicio}`)) continue;
      lista.push({
        id: `horario-${h.id}`,
        tipo: "horario",
        titulo: "Horário aberto",
        detalhe: "Papo reto disponível",
        data: h.data,
        inicio: h.hora_inicio,
        fim: h.hora_fim,
        rota: "/papo-reto/agendar",
      });
    }
  }

  return lista.sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio));
}

export function useAgenda(acesso: Acesso, habilitado: boolean) {
  const v = tiposPermitidos(acesso);
  return useQuery({
    queryKey: ["agenda", v.eventos, v.ebd, v.papo, v.atividades],
    enabled: habilitado,
    queryFn: () => carregarAgenda(v),
  });
}

/**
 * Distribui os compromissos de um dia em colunas para que os que se
 * sobrepõem fiquem lado a lado. Devolve a coluna de cada um e quantas
 * colunas o grupo de sobreposição usa.
 */
export function colunasDoDia<T extends { inicio: string; fim: string }>(
  itens: T[],
): { item: T; coluna: number; colunas: number }[] {
  const ordenados = [...itens].sort((a, b) => minutos(a.inicio) - minutos(b.inicio));
  const resultado: { item: T; coluna: number; colunas: number }[] = [];
  let grupo: { item: T; coluna: number; colunas: number }[] = [];
  let fimDoGrupo = -1;
  let fimDasColunas: number[] = [];

  const fecharGrupo = () => {
    const total = Math.max(1, fimDasColunas.length);
    for (const g of grupo) g.colunas = total;
    resultado.push(...grupo);
    grupo = [];
    fimDasColunas = [];
  };

  for (const item of ordenados) {
    const ini = minutos(item.inicio);
    const fim = Math.max(minutos(item.fim), ini + 30);
    if (grupo.length > 0 && ini >= fimDoGrupo) fecharGrupo();
    let coluna = fimDasColunas.findIndex((f) => f <= ini);
    if (coluna === -1) {
      coluna = fimDasColunas.length;
      fimDasColunas.push(fim);
    } else {
      fimDasColunas[coluna] = fim;
    }
    grupo.push({ item, coluna, colunas: 1 });
    fimDoGrupo = grupo.length === 1 ? fim : Math.max(fimDoGrupo, fim);
  }
  if (grupo.length > 0) fecharGrupo();
  return resultado;
}
