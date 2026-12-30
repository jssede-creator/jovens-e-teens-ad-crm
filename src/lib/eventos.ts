import { supabase } from "@/integrations/supabase/client";
import { registrarAuditoria } from "@/lib/auditoria";

/** Tipos, listas e consultas compartilhadas pelo módulo de Eventos. */

export type StatusEvento = "aberto" | "encerrado" | "cancelado";

export type Evento = {
  id: string;
  titulo: string;
  descricao: string | null;
  categoria: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  congregacao_id: string | null;
  congregacao: string;
  local: string;
  /** Nulo é evento gratuito. */
  taxa: number | null;
  vagas: number | null;
  status: StatusEvento;
  /** Quem confere o PIX e aprova as inscrições. Nulo: qualquer liderança de eventos. */
  aprovador_id: string | null;
  aprovador_nome: string | null;
  /** Quem marca presença na entrada. Nulo: qualquer liderança de eventos. */
  checkin_responsavel_id: string | null;
  checkin_responsavel_nome: string | null;
  inscritos: number;
  /** Inscrição confirmada da própria conta, quando existe. */
  minhaInscricao: string | null;
  /** Estado do pagamento da própria inscrição. */
  meuPagamento: Pagamento | null;
  meuCodigo: string | null;
  minhaConfirmacao: string | null;
};

export type Pagamento = "isento" | "pendente" | "confirmado";

export const PAGAMENTO: Record<Pagamento, { rotulo: string; classe: string }> = {
  isento: {
    rotulo: "Inscrito",
    classe: "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300",
  },
  pendente: {
    rotulo: "Aguardando aprovação",
    classe: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  },
  confirmado: {
    rotulo: "Pagamento aprovado",
    classe: "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300",
  },
};

export type Inscricao = {
  id: string;
  evento_id: string;
  /** Nulo em entrada na hora de quem não tem conta no CRM. */
  user_id: string | null;
  cadastro_id: string | null;
  nome: string;
  email: string;
  observacao: string | null;
  status: "confirmada" | "cancelada";
  pagamento: Pagamento;
  codigo: string | null;
  confirmado_em: string | null;
  confirmado_por_nome: string | null;
  created_at: string;
  /** "reserva": inscrição normal; "na_hora": exceção registrada na entrada. */
  origem: OrigemInscricao;
  excecao_motivo: string | null;
  presenca: "presente" | "ausente" | null;
  presenca_em: string | null;
  presenca_por_nome: string | null;
};

export type OrigemInscricao = "reserva" | "na_hora";

/** Situação de presença exibida: quem não fez check-in vira ausente depois do evento. */
export type SituacaoPresenca = "presente" | "ausente" | "aguardando";

export const SITUACAO_PRESENCA: Record<SituacaoPresenca, { rotulo: string; classe: string }> = {
  presente: {
    rotulo: "Presente",
    classe: "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300",
  },
  ausente: {
    rotulo: "Ausente",
    classe: "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300",
  },
  aguardando: { rotulo: "Aguardando", classe: "bg-jt-panel-2 text-jt-muted" },
};

/** Motivos de entrada sem inscrição (fluxo de exceção do check-in). */
export const MOTIVOS_ENTRADA_NA_HORA = [
  "Não fez a inscrição a tempo",
  "Inscrição não aparece no sistema",
  "Convidado ou visitante",
  "Vagas esgotadas, entrada liberada",
  "Outro",
] as const;

export { LOCAIS as LOCAIS_EVENTO } from "@/lib/locais";

export const CATEGORIAS_EVENTO = [
  "Culto",
  "Encontro",
  "Workshop",
  "Retiro",
  "Ensaio",
  "Ação social",
  "Confraternização",
] as const;

export const STATUS_EVENTO: Record<StatusEvento, { rotulo: string; classe: string }> = {
  aberto: {
    rotulo: "Inscrições abertas",
    classe: "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300",
  },
  encerrado: { rotulo: "Encerrado", classe: "bg-jt-panel-2 text-jt-muted" },
  cancelado: {
    rotulo: "Cancelado",
    classe: "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300",
  },
};

/** Vagas restantes; nulo quando o evento não tem limite. */
export function vagasRestantes(e: Evento): number | null {
  if (e.vagas == null) return null;
  return Math.max(e.vagas - e.inscritos, 0);
}

/** Aceita novas inscrições? */
export function aceitaInscricao(e: Evento, hoje: string): boolean {
  if (e.status !== "aberto") return false;
  if (e.data < hoje) return false;
  const restantes = vagasRestantes(e);
  return restantes == null || restantes > 0;
}

/** Evento sem taxa não fica devendo nada; com taxa, nasce pendente de PIX. */
export function pagamentoInicial(evento: Pick<Evento, "taxa">): Pagamento {
  return evento.taxa == null || evento.taxa === 0 ? "isento" : "pendente";
}

export function taxaFormatada(taxa: number | null): string {
  if (taxa == null || taxa === 0) return "Gratuito";
  return taxa.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Eventos com congregação, contagem de inscritos e a inscrição da conta. */
export async function carregarEventos(userId: string | null) {
  const [eventos, congregacoes, contagem, minhas] = await Promise.all([
    supabase.from("eventos").select("*").order("data"),
    supabase.from("congregacoes").select("id, nome"),
    supabase.rpc("eventos_inscritos"),
    userId
      ? supabase.from("evento_inscricoes").select("*").eq("user_id", userId)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (eventos.error) throw eventos.error;
  if (congregacoes.error) throw congregacoes.error;

  const nomeCongregacao = new Map((congregacoes.data ?? []).map((c) => [c.id, c.nome]));
  const inscritosPorEvento = new Map(
    ((contagem.data ?? []) as { evento_id: string; inscritos: number }[]).map((c) => [
      c.evento_id,
      Number(c.inscritos),
    ]),
  );
  const minhasPorEvento = new Map(
    ((minhas.data ?? []) as Record<string, unknown>[])
      .filter((i) => i["status"] === "confirmada")
      .map((i) => [i["evento_id"] as string, i]),
  );

  return ((eventos.data ?? []) as Record<string, unknown>[]).map((e) => ({
    ...(e as unknown as Omit<Evento, "congregacao" | "inscritos" | "minhaInscricao">),
    taxa: e["taxa"] == null ? null : Number(e["taxa"]),
    // Antes da migração do aprovador as colunas não existem.
    aprovador_id: (e["aprovador_id"] as string | null | undefined) ?? null,
    aprovador_nome: (e["aprovador_nome"] as string | null | undefined) ?? null,
    checkin_responsavel_id: (e["checkin_responsavel_id"] as string | null | undefined) ?? null,
    checkin_responsavel_nome: (e["checkin_responsavel_nome"] as string | null | undefined) ?? null,
    congregacao: e["congregacao_id"]
      ? (nomeCongregacao.get(e["congregacao_id"] as string) ?? "—")
      : "Regional",
    inscritos: inscritosPorEvento.get(e["id"] as string) ?? 0,
    minhaInscricao: (minhasPorEvento.get(e["id"] as string)?.["id"] as string) ?? null,
    meuPagamento:
      (minhasPorEvento.get(e["id"] as string)?.["pagamento"] as Pagamento | undefined) ?? null,
    meuCodigo: (minhasPorEvento.get(e["id"] as string)?.["codigo"] as string | null) ?? null,
    minhaConfirmacao:
      (minhasPorEvento.get(e["id"] as string)?.["confirmado_em"] as string | null) ?? null,
  })) as Evento[];
}

/** Inscrições com PIX aguardando aprovação da liderança, em todos os eventos. */
export async function carregarPendentes(): Promise<Inscricao[]> {
  const { data, error } = await supabase
    .from("evento_inscricoes")
    .select("*")
    .eq("pagamento", "pendente")
    .eq("status", "confirmada")
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as unknown as Inscricao[];
}

/**
 * Aprova o pagamento de uma inscrição, ou desfaz a aprovação. Devolve a data
 * gravada e quem aprovou, para montar o comprovante.
 */
export async function aprovarInscricao(
  inscricao: Pick<Inscricao, "id" | "nome">,
  evento: Pick<Evento, "id" | "titulo" | "taxa"> | null,
  aprovando: boolean,
) {
  const { data: sessao } = await supabase.auth.getSession();
  const user = sessao.session?.user;
  const confirmadoEm = new Date().toISOString();
  const confirmadoPor =
    (user?.user_metadata?.["nome"] as string | undefined) ?? user?.email ?? null;

  const registro = aprovando
    ? {
        pagamento: "confirmado",
        confirmado_em: confirmadoEm,
        confirmado_por: user?.id ?? null,
        confirmado_por_nome: confirmadoPor,
      }
    : {
        pagamento: evento ? pagamentoInicial(evento) : "pendente",
        confirmado_em: null,
        confirmado_por: null,
        confirmado_por_nome: null,
      };

  const { error } = await supabase
    .from("evento_inscricoes")
    .update(registro as never)
    .eq("id", inscricao.id);
  if (error) throw error;

  await registrarAuditoria({
    acao: aprovando ? "aprovou pagamento" : "desfez aprovação",
    entidade: "evento",
    entidadeId: evento?.id ?? null,
    detalhe: inscricao.nome + (evento ? " · " + evento.titulo : ""),
  });
  return { confirmadoEm, confirmadoPor };
}

/**
 * Pode aprovar as inscrições deste evento? Mesma regra do banco
 * (pode_aprovar_inscricao): admin, o aprovador escolhido ou, se o evento não
 * tem aprovador, quem gerencia eventos.
 */
export function podeAprovar(
  evento: Pick<Evento, "aprovador_id"> | null | undefined,
  conta: { userId: string | null; isAdmin: boolean; gerenciaEventos: boolean },
): boolean {
  if (!evento) return false;
  if (conta.isAdmin) return true;
  if (evento.aprovador_id) return evento.aprovador_id === conta.userId;
  return conta.gerenciaEventos;
}

/**
 * Pode fazer o check-in deste evento? Mesma regra do banco (pode_fazer_checkin):
 * admin, o responsável escolhido ou, sem responsável, quem gerencia eventos.
 */
export function podeFazerCheckin(
  evento: Pick<Evento, "checkin_responsavel_id"> | null | undefined,
  conta: { userId: string | null; isAdmin: boolean; gerenciaEventos: boolean },
): boolean {
  if (!evento) return false;
  if (conta.isAdmin) return true;
  if (evento.checkin_responsavel_id) return evento.checkin_responsavel_id === conta.userId;
  return conta.gerenciaEventos;
}

/** O evento já terminou (data e horário de término no passado)? */
export function eventoTerminou(
  evento: Pick<Evento, "data" | "hora_fim">,
  agora = new Date(),
): boolean {
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
  if (evento.data !== hoje) return evento.data < hoje;
  const minutos = `${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`;
  return evento.hora_fim.slice(0, 5) <= minutos;
}

/** Presença para exibir e contar: sem check-in até o fim do evento é ausência. */
export function situacaoPresenca(
  inscricao: Pick<Inscricao, "presenca">,
  evento: Pick<Evento, "data" | "hora_fim">,
  agora = new Date(),
): SituacaoPresenca {
  if (inscricao.presenca === "presente") return "presente";
  if (inscricao.presenca === "ausente") return "ausente";
  return eventoTerminou(evento, agora) ? "ausente" : "aguardando";
}

/** Inscrições de um evento (todas as situações), da mais antiga para a mais nova. */
export async function carregarInscricoes(eventoId: string): Promise<Inscricao[]> {
  const { data, error } = await supabase
    .from("evento_inscricoes")
    .select("*")
    .eq("evento_id", eventoId)
    .order("nome");
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((i) => ({
    ...(i as unknown as Inscricao),
    // Antes da migração de presença as colunas não existem.
    origem: ((i["origem"] as OrigemInscricao | undefined) ?? "reserva") as OrigemInscricao,
    excecao_motivo: (i["excecao_motivo"] as string | null | undefined) ?? null,
    presenca: (i["presenca"] as Inscricao["presenca"] | undefined) ?? null,
    presenca_em: (i["presenca_em"] as string | null | undefined) ?? null,
    presenca_por_nome: (i["presenca_por_nome"] as string | null | undefined) ?? null,
    cadastro_id: (i["cadastro_id"] as string | null | undefined) ?? null,
  }));
}

/** Texto do local para exibir: o local é opcional no cadastro do evento. */
export function localDoEvento(local: string | null | undefined): string {
  return local?.trim() ? local : "Local a definir";
}
