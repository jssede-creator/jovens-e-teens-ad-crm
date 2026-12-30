import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Trash2 } from "lucide-react";
import { useState } from "react";

import { Field, PillButton, TextInput } from "@/components/cadastro/ui";
import { AvatarIniciais } from "@/components/crm/pagina";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { CHAVE_ALERTAS } from "@/lib/alertas";
import { registrarAuditoria } from "@/lib/auditoria";
import { iniciais } from "@/lib/ebd";
import { mensagemErro } from "@/lib/formato";

type Pessoa = { id: string; nome: string; congregacao: string };

/**
 * Professores da classe (vários) e quantas faltas seguidas geram o alerta
 * pastoral. Os professores recebem os alertas da classe e têm a presença
 * contada na chamada.
 */
export function ConfigurarClasseDialog({
  aberto,
  onFechar,
  turmaId,
  professores,
  faltasParaAlerta,
  pessoas,
}: {
  aberto: boolean;
  onFechar: () => void;
  turmaId: string;
  professores: { cadastroId: string; nome: string }[];
  faltasParaAlerta: number;
  pessoas: Pessoa[];
}) {
  const queryClient = useQueryClient();
  const [limite, setLimite] = useState(String(faltasParaAlerta));
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [chaveAtual, setChaveAtual] = useState(false);

  if (aberto !== chaveAtual) {
    setChaveAtual(aberto);
    if (aberto) {
      setLimite(String(faltasParaAlerta));
      setBusca("");
      setErro("");
    }
  }

  const atualizar = async () => {
    await queryClient.invalidateQueries({ queryKey: ["ebd-classe", turmaId] });
    await queryClient.invalidateQueries({ queryKey: ["ebd-turmas"] });
    await queryClient.invalidateQueries({ queryKey: CHAVE_ALERTAS });
  };

  const adicionar = useMutation({
    mutationFn: async (p: Pessoa) => {
      const { error } = await supabase
        .from("ebd_turma_professores")
        .insert({ turma_id: turmaId, cadastro_id: p.id });
      if (error) throw error;
      await registrarAuditoria({
        acao: "definiu professor",
        entidade: "ebd_turma",
        entidadeId: turmaId,
        detalhe: p.nome,
      });
    },
    onSuccess: async () => {
      setBusca("");
      setErro("");
      await atualizar();
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const remover = useMutation({
    mutationFn: async (p: { cadastroId: string; nome: string }) => {
      const { error } = await supabase
        .from("ebd_turma_professores")
        .delete()
        .eq("turma_id", turmaId)
        .eq("cadastro_id", p.cadastroId);
      if (error) throw error;
      await registrarAuditoria({
        acao: "removeu professor",
        entidade: "ebd_turma",
        entidadeId: turmaId,
        detalhe: p.nome,
      });
    },
    onSuccess: atualizar,
    onError: (e) => setErro(mensagemErro(e)),
  });

  const salvarLimite = useMutation({
    mutationFn: async () => {
      const n = Number(limite);
      if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error("limite");
      const { error } = await supabase
        .from("ebd_turmas")
        .update({ faltas_para_alerta: n })
        .eq("id", turmaId);
      if (error) throw error;
    },
    onSuccess: async () => {
      setErro("");
      await atualizar();
      onFechar();
    },
    onError: (e) =>
      setErro((e as Error).message === "limite" ? "Use um número de 1 a 20." : mensagemErro(e)),
  });

  const termo = busca.trim().toLowerCase();
  const jaSao = new Set(professores.map((p) => p.cadastroId));
  const encontrados =
    termo.length >= 2
      ? pessoas.filter((p) => !jaSao.has(p.id) && p.nome.toLowerCase().includes(termo)).slice(0, 8)
      : [];

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <GraduationCap className="h-5 w-5 text-jt-gold" aria-hidden /> Professores e alerta
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            Os professores recebem os alertas de ausência desta classe, e a presença deles também
            entra na chamada.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section className="space-y-2">
            <p className="text-sm font-medium text-jt-text">Professores</p>
            {professores.length === 0 ? (
              <p className="text-xs text-jt-muted">Nenhum professor definido.</p>
            ) : (
              <ul className="space-y-2">
                {professores.map((p) => (
                  <li
                    key={p.cadastroId}
                    className="flex items-center gap-3 rounded-xl border border-jt-line px-3 py-2"
                  >
                    <AvatarIniciais texto={iniciais(p.nome)} tamanho="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm">{p.nome}</span>
                    <button
                      type="button"
                      aria-label={`Remover ${p.nome} dos professores`}
                      disabled={remover.isPending}
                      onClick={() => remover.mutate(p)}
                      className="grid h-7 w-7 place-items-center rounded-full text-jt-muted hover:bg-red-50 hover:text-jt-coral dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <TextInput
              value={busca}
              onValueChange={setBusca}
              placeholder="Adicionar professor: digite o nome"
              aria-label="Buscar membro para adicionar como professor"
            />
            {termo.length >= 2 ? (
              <ul className="max-h-48 overflow-y-auto rounded-xl border border-jt-line">
                {encontrados.length === 0 ? (
                  <li className="px-3 py-2 text-xs text-jt-muted">Nenhum membro com esse nome.</li>
                ) : (
                  encontrados.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={adicionar.isPending}
                        onClick={() => adicionar.mutate(p)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-jt-panel-2"
                      >
                        <AvatarIniciais texto={iniciais(p.nome)} tamanho="sm" />
                        <span className="min-w-0 flex-1 truncate">{p.nome}</span>
                        <span className="shrink-0 text-xs text-jt-muted">{p.congregacao}</span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
          </section>

          <Field
            label="Faltas seguidas para alertar"
            dica="Quando um aluno ou professor chega a esse número de faltas seguidas, os professores e a liderança recebem o alerta."
          >
            <TextInput
              type="number"
              min={1}
              max={20}
              inputMode="numeric"
              value={limite}
              onValueChange={setLimite}
              className="w-28"
            />
          </Field>

          {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}
        </div>

        <DialogFooter>
          <PillButton variante="ghost" onClick={onFechar}>
            Fechar
          </PillButton>
          <PillButton disabled={salvarLimite.isPending} onClick={() => salvarLimite.mutate()}>
            {salvarLimite.isPending ? "Salvando…" : "Salvar"}
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
