import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Lock, NotebookPen, Trash2 } from "lucide-react";
import { useState } from "react";

import { PillButton } from "@/components/cadastro/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { registrarAuditoria } from "@/lib/auditoria";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { nomeDaSessao, tabelaAusente } from "@/lib/membros";

/**
 * Anotações pastorais do Papo reto. Ficam em tabela própria, legível só por
 * quem tem "Ver anotações pastorais": quem agendou nunca as vê.
 */

type AnotacaoPapo = {
  id: string;
  agendamento_id: string;
  corpo: string;
  autor_id: string | null;
  autor_nome: string;
  created_at: string;
};

const CHAVE = ["papo-reto-anotacoes"];

/** Todas as anotações que a conta pode ler; nulo antes da migração. */
export function useAnotacoesPapo(habilitado: boolean) {
  return useQuery({
    queryKey: CHAVE,
    enabled: habilitado,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("papo_reto_anotacoes")
        .select("id, agendamento_id, corpo, autor_id, autor_nome, created_at")
        .order("created_at", { ascending: false });
      if (error) {
        if (tabelaAusente(error)) return null;
        throw error;
      }
      return (data ?? []) as AnotacaoPapo[];
    },
  });
}

export type AgendamentoAnotado = {
  id: string;
  solicitante_nome: string;
  assunto: string;
  data: string;
};

export function AnotacoesPapoDialog({
  agendamento,
  anotacoes,
  usuarioId,
  isAdmin,
  onFechar,
}: {
  agendamento: AgendamentoAnotado | null;
  anotacoes: AnotacaoPapo[];
  usuarioId: string | null;
  isAdmin: boolean;
  onFechar: () => void;
}) {
  const queryClient = useQueryClient();
  const [corpo, setCorpo] = useState("");
  const [erro, setErro] = useState("");
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);

  const chave = agendamento?.id ?? null;
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setCorpo("");
    setErro("");
  }

  const lista = agendamento ? anotacoes.filter((a) => a.agendamento_id === agendamento.id) : [];

  const salvar = useMutation({
    mutationFn: async () => {
      if (!agendamento) return;
      const texto = corpo.trim();
      if (!texto) throw new Error("vazio");
      const sessao = await nomeDaSessao();
      const { error } = await supabase.from("papo_reto_anotacoes").insert({
        agendamento_id: agendamento.id,
        corpo: texto,
        autor_id: sessao.id,
        autor_nome: sessao.nome,
      });
      if (error) throw error;
      // A auditoria registra só que houve anotação, nunca o conteúdo.
      await registrarAuditoria({
        acao: "anotou",
        entidade: "papo_reto",
        entidadeId: agendamento.id,
        detalhe: "Anotação pastoral",
      });
    },
    onSuccess: async () => {
      setCorpo("");
      setErro("");
      await queryClient.invalidateQueries({ queryKey: CHAVE });
    },
    onError: (e) =>
      setErro((e as Error).message === "vazio" ? "Escreva a anotação." : mensagemErro(e)),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("papo_reto_anotacoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE }),
    onError: (e) => setErro(mensagemErro(e)),
  });

  return (
    <Dialog open={agendamento != null} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <NotebookPen className="h-5 w-5 text-jt-gold" aria-hidden /> Anotações pastorais
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            {agendamento
              ? `${agendamento.solicitante_nome}, ${dataParaBR(agendamento.data)}: ${agendamento.assunto}`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <p className="flex items-start gap-2 rounded-xl bg-jt-panel-2 p-3 text-xs text-jt-muted">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          Sigiloso: só quem tem a permissão “Ver anotações pastorais” lê. Quem agendou não vê.
        </p>

        <div className="space-y-2">
          <Textarea
            value={corpo}
            onChange={(e) => setCorpo(e.target.value)}
            rows={4}
            aria-label="Nova anotação pastoral"
            placeholder="O que foi conversado, encaminhamentos, próximo passo…"
            className="border-jt-line bg-jt-panel text-sm text-jt-text placeholder:text-jt-muted focus-visible:ring-jt-gold"
          />
          {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}
          <div className="flex justify-end">
            <PillButton
              className="h-9 rounded-full px-4 text-[13px]"
              disabled={salvar.isPending}
              onClick={() => salvar.mutate()}
            >
              {salvar.isPending ? "Salvando…" : "Adicionar anotação"}
            </PillButton>
          </div>
        </div>

        {lista.length === 0 ? (
          <p className="py-4 text-center text-sm text-jt-muted">
            Nenhuma anotação nesta conversa ainda.
          </p>
        ) : (
          <ul className="divide-y divide-jt-line border-t border-jt-line">
            {lista.map((a) => (
              <li key={a.id} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs text-jt-muted">
                    {a.autor_nome},{" "}
                    {formatDistanceToNow(new Date(a.created_at), { addSuffix: true, locale: ptBR })}
                  </p>
                  {isAdmin || (usuarioId && a.autor_id === usuarioId) ? (
                    <button
                      type="button"
                      aria-label="Excluir anotação"
                      disabled={excluir.isPending}
                      onClick={() => excluir.mutate(a.id)}
                      className="text-jt-muted hover:text-jt-coral"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : null}
                </div>
                <p className="mt-1 whitespace-pre-line text-sm text-jt-text">{a.corpo}</p>
              </li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <PillButton variante="ghost" onClick={onFechar}>
            Fechar
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
