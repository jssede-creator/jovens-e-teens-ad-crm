import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

/**
 * Área de visitantes. O visitante chega pelo QR code do culto (formulário
 * público) ou pela recepção, e o CRM acompanha os passos até ele se integrar.
 * Quem cuida precisa da permissão "visitantes" (Recepção de visitantes).
 */

export type Etapa = "novo" | "contatado" | "voltou" | "acompanhamento" | "integrado" | "arquivado";

/** Os passos do caminho, na ordem. "Arquivado" fica fora do caminho. */
export const ETAPAS: Record<Etapa, { rotulo: string; descricao: string; classe: string }> = {
  novo: {
    rotulo: "Chegou",
    descricao: "Veio pela primeira vez e ainda não recebeu contato.",
    classe: "bg-jt-gold/15 text-jt-gold dark:text-blue-300",
  },
  contatado: {
    rotulo: "Boas-vindas",
    descricao: "Já recebeu a mensagem de boas-vindas.",
    classe: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  },
  voltou: {
    rotulo: "Voltou",
    descricao: "Veio mais de uma vez.",
    classe: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  },
  acompanhamento: {
    rotulo: "Acolhido",
    descricao: "Tem um padrinho ou líder acompanhando.",
    classe: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  integrado: {
    rotulo: "Membro",
    descricao: "Virou membro: está ligado a um cadastro.",
    classe: "bg-jt-success/15 text-jt-success",
  },
  arquivado: {
    rotulo: "Arquivado",
    descricao: "Fora do acompanhamento. Se voltar pelo QR code, reaparece como “Voltou”.",
    classe: "bg-jt-panel-2 text-jt-muted",
  },
};

export const CAMINHO: Etapa[] = ["novo", "contatado", "voltou", "acompanhamento", "integrado"];

export const FAIXAS_IDADE = [
  { valor: "12-17", rotulo: "12 a 17" },
  { valor: "18-25", rotulo: "18 a 25" },
  { valor: "26+", rotulo: "26 ou mais" },
] as const;

export function rotuloFaixa(faixa: string | null): string {
  return FAIXAS_IDADE.find((f) => f.valor === faixa)?.rotulo ?? "—";
}

export const COMO_CONHECEU = [
  "Convite de amigo",
  "Família",
  "Instagram",
  "Evento",
  "Passando na rua",
  "Outro",
] as const;

export const CANAIS_CONTATO = [
  { valor: "whatsapp", rotulo: "WhatsApp" },
  { valor: "ligacao", rotulo: "Ligação" },
  { valor: "pessoalmente", rotulo: "Pessoalmente" },
  { valor: "visita", rotulo: "Visita em casa" },
  { valor: "outro", rotulo: "Outro" },
] as const;

/** Sem contato depois de 48 horas da chegada vira alerta. */
export const HORAS_SEM_CONTATO = 48;
/** Sem voltar há 3 semanas vira alerta. */
export const DIAS_SEM_VOLTAR = 21;

export type Visitante = {
  id: string;
  nome: string;
  telefone: string;
  faixa_idade: string | null;
  como_conheceu: string | null;
  quer_contato: boolean;
  responsavel_legal_nome: string | null;
  responsavel_legal_telefone: string | null;
  congregacao_id: string | null;
  congregacao: string | null;
  origem: "qr" | "recepcao";
  etapa: Etapa;
  padrinho_cadastro_id: string | null;
  padrinho_nome: string | null;
  cadastro_id: string | null;
  cadastro_nome: string | null;
  primeira_visita: string;
  ultima_visita: string;
  visitas: number;
  ultimo_contato_em: string | null;
  observacao: string | null;
  created_at: string;
};

export type Pendencia = "sem_contato" | "sumiu";

export const PENDENCIAS: Record<Pendencia, string> = {
  sem_contato: "Sem contato há mais de 48h",
  sumiu: "Não volta há 3 semanas",
};

function diaLocal(isoData: string): Date {
  const [a, m, d] = isoData.split("-").map(Number);
  return new Date(a!, m! - 1, d!);
}

/** O que falta fazer com o visitante, se algo estiver atrasado. */
export function pendenciaVisitante(v: Visitante, agora = new Date()): Pendencia | null {
  if (v.etapa === "novo") {
    const horas = (agora.getTime() - new Date(v.created_at).getTime()) / 3_600_000;
    return horas >= HORAS_SEM_CONTATO ? "sem_contato" : null;
  }
  if (v.etapa === "contatado" || v.etapa === "voltou" || v.etapa === "acompanhamento") {
    const limite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    limite.setDate(limite.getDate() - DIAS_SEM_VOLTAR);
    const semVoltar = diaLocal(v.ultima_visita) <= limite;
    const contatoRecente = v.ultimo_contato_em != null && new Date(v.ultimo_contato_em) > limite;
    return semVoltar && !contatoRecente ? "sumiu" : null;
  }
  return null;
}

/** Telefone só com dígitos, exibido como (11) 98765-4321. */
export function formatarTelefone(tel: string | null | undefined): string {
  const d = (tel ?? "").replace(/[^0-9]/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

/** Link do WhatsApp com a mensagem já escrita. */
export function linkWhatsAppMensagem(tel: string | null | undefined, texto: string): string | null {
  const d = (tel ?? "").replace(/[^0-9]/g, "");
  if (d.length < 10) return null;
  const numero = d.length <= 11 ? `55${d}` : d;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export function mensagemBoasVindas(nome: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] ?? nome;
  return (
    `Oi, ${primeiro}! Que alegria ter você com a gente no culto dos Jovens e Teens da AD. ` +
    `Esperamos te ver de novo! Se precisar de qualquer coisa, ou quiser um pedido de oração, é só responder aqui.`
  );
}

export const CHAVE_VISITANTES = ["visitantes"];

export function visitantesAusente(e: unknown): boolean {
  const codigo = (e as { code?: string } | null)?.code ?? "";
  return ["42P01", "PGRST205", "PGRST204", "PGRST202", "42883"].includes(codigo);
}

export const AVISO_MIGRACAO_VISITANTES =
  "A área de visitantes ainda não existe no banco. Peça para aplicar a migração visitantes.";

export function useVisitantes(habilitado: boolean) {
  return useQuery({
    queryKey: CHAVE_VISITANTES,
    enabled: habilitado,
    queryFn: async (): Promise<Visitante[] | null> => {
      const { data, error } = await supabase.rpc("visitantes_listar");
      if (error) {
        if (visitantesAusente(error)) return null;
        throw error;
      }
      return (data ?? []) as Visitante[];
    },
  });
}

export function useAtualizarVisitante() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      campos,
    }: {
      id: string;
      campos: {
        etapa?: Etapa;
        padrinho_cadastro_id?: string | null;
        cadastro_id?: string | null;
        observacao?: string | null;
        congregacao_id?: string | null;
      };
    }) => {
      const { error } = await supabase.from("visitantes").update(campos).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_VISITANTES }),
  });
}

export function useRegistrarContato() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { id: string; canal: string; observacao: string }) => {
      const { error } = await supabase.rpc("visitante_registrar_contato", {
        _id: a.id,
        _canal: a.canal,
        _observacao: a.observacao,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_VISITANTES }),
  });
}

export function useRegistrarVisita() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { id: string; data: string }) => {
      const { error } = await supabase
        .from("visitante_visitas")
        .insert({ visitante_id: a.id, data: a.data, origem: "recepcao" });
      if (error) {
        if (error.code === "23505") throw new Error("Essa visita já estava registrada nesse dia.");
        throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_VISITANTES }),
  });
}

export function useExcluirVisitante() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("visitantes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_VISITANTES }),
  });
}

export type ContatoVisitante = {
  id: string;
  canal: string;
  observacao: string | null;
  autor_nome: string | null;
  created_at: string;
};

export function useHistoricoVisitante(id: string | null) {
  return useQuery({
    queryKey: [...CHAVE_VISITANTES, "historico", id],
    enabled: id != null,
    queryFn: async () => {
      const [contatos, visitas] = await Promise.all([
        supabase
          .from("visitante_contatos")
          .select("id, canal, observacao, autor_nome, created_at")
          .eq("visitante_id", id!)
          .order("created_at", { ascending: false }),
        supabase
          .from("visitante_visitas")
          .select("id, data, origem")
          .eq("visitante_id", id!)
          .order("data", { ascending: false }),
      ]);
      if (contatos.error) throw contatos.error;
      if (visitas.error) throw visitas.error;
      return {
        contatos: (contatos.data ?? []) as ContatoVisitante[],
        visitas: (visitas.data ?? []) as { id: string; data: string; origem: string }[],
      };
    },
  });
}

/** Resultado do registro: 'novo', 'voltou' (já existia) ou 'mesmo_dia' (já registrado hoje). */
export const RESULTADO_REGISTRO: Record<string, string> = {
  novo: "Visitante registrado.",
  voltou: "Essa pessoa já tinha vindo: registramos mais uma visita.",
  mesmo_dia: "Essa pessoa já estava registrada nesse dia.",
};
