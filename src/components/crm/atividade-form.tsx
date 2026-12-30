import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Repeat } from "lucide-react";
import { useState } from "react";

import { Field, PillButton, TextInput } from "@/components/cadastro/ui";
import { SelectCampo } from "@/components/crm/campos";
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
import { CHAVE_ALERTAS } from "@/lib/alertas";
import {
  CHAVE_ATIVIDADES,
  DIAS_SEMANA,
  HORARIOS_ATIVIDADE,
  type Atividade,
  type TipoAtividade,
} from "@/lib/atividades";
import { registrarAuditoria } from "@/lib/auditoria";
import { mensagemErro } from "@/lib/formato";
import { cn } from "@/lib/utils";

type Form = {
  tipo_id: string;
  nome: string;
  congregacao_id: string;
  dia_semana: string;
  hora_inicio: string;
  hora_fim: string;
  local: string;
  descricao: string;
  faltas: string;
  ativa: boolean;
};

const VAZIO: Form = {
  tipo_id: "",
  nome: "",
  congregacao_id: "",
  dia_semana: "",
  hora_inicio: "",
  hora_fim: "",
  local: "",
  descricao: "",
  faltas: "",
  ativa: true,
};

/** Criar ou editar uma atividade fixa. */
export function AtividadeDialog({
  aberto,
  onFechar,
  editando,
  tipos,
  congregacoes,
  onSalvo,
}: {
  aberto: boolean;
  onFechar: () => void;
  editando: Atividade | null;
  tipos: TipoAtividade[];
  congregacoes: { id: string; nome: string }[];
  onSalvo?: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>(VAZIO);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);

  const chave = aberto ? (editando?.id ?? "nova") : null;
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setErros({});
    setErro("");
    setForm(
      editando
        ? {
            tipo_id: editando.tipo_id,
            nome: editando.nome,
            congregacao_id: editando.congregacao_id,
            dia_semana: String(editando.dia_semana),
            hora_inicio: editando.hora_inicio.slice(0, 5),
            hora_fim: editando.hora_fim.slice(0, 5),
            local: editando.local ?? "",
            descricao: editando.descricao ?? "",
            faltas: editando.faltas_para_alerta != null ? String(editando.faltas_para_alerta) : "",
            ativa: editando.ativa,
          }
        : VAZIO,
    );
  }

  const campo = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const tipoEscolhido = tipos.find((t) => t.id === form.tipo_id);

  const salvar = useMutation({
    mutationFn: async () => {
      const novos: Record<string, string> = {};
      if (!form.tipo_id) novos["tipo_id"] = "Escolha o tipo.";
      if (!form.nome.trim()) novos["nome"] = "Dê um nome à atividade.";
      if (!form.congregacao_id) novos["congregacao_id"] = "Escolha a congregação.";
      if (!form.dia_semana) novos["dia_semana"] = "Escolha o dia.";
      if (!form.hora_inicio) novos["hora_inicio"] = "Escolha o início.";
      if (!form.hora_fim) novos["hora_fim"] = "Escolha o término.";
      if (form.hora_inicio && form.hora_fim && form.hora_fim <= form.hora_inicio) {
        novos["hora_fim"] = "O término precisa ser depois do início.";
      }
      const faltas = form.faltas.trim() ? Number(form.faltas) : null;
      if (faltas != null && (!Number.isInteger(faltas) || faltas < 1 || faltas > 20)) {
        novos["faltas"] = "Use um número de 1 a 20, ou deixe em branco.";
      }
      setErros(novos);
      if (Object.keys(novos).length > 0) throw new Error("validacao");

      const registro = {
        tipo_id: form.tipo_id,
        nome: form.nome.trim(),
        congregacao_id: form.congregacao_id,
        dia_semana: Number(form.dia_semana),
        hora_inicio: form.hora_inicio,
        hora_fim: form.hora_fim,
        local: form.local.trim() || null,
        descricao: form.descricao.trim() || null,
        faltas_para_alerta: faltas,
        ativa: form.ativa,
      };
      if (editando) {
        const { error } = await supabase.from("atividades").update(registro).eq("id", editando.id);
        if (error) throw error;
        await registrarAuditoria({
          acao: "editou",
          entidade: "atividade",
          entidadeId: editando.id,
          detalhe: registro.nome,
        });
        return editando.id;
      }
      const { data, error } = await supabase
        .from("atividades")
        .insert(registro)
        .select("id")
        .single();
      if (error) throw error;
      await registrarAuditoria({
        acao: "criou",
        entidade: "atividade",
        entidadeId: data.id,
        detalhe: registro.nome,
      });
      return data.id;
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: CHAVE_ATIVIDADES });
      await queryClient.invalidateQueries({ queryKey: CHAVE_ALERTAS });
      await queryClient.invalidateQueries({ queryKey: ["calendario"] });
      onSalvo?.(id);
      onFechar();
    },
    onError: (e) => {
      if ((e as Error).message !== "validacao") setErro(mensagemErro(e));
    },
  });

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Repeat className="h-5 w-5 text-jt-gold" aria-hidden />
            {editando ? "Editar atividade" : "Nova atividade fixa"}
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            Um encontro que se repete toda semana na congregação, como a oração de terça ou o ensaio
            do louvor.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo" obrigatorio erro={erros["tipo_id"]}>
              <SelectCampo
                opcoes={tipos
                  .filter((t) => t.ativo || t.id === form.tipo_id)
                  .map((t) => ({ valor: t.id, rotulo: t.nome }))}
                valor={form.tipo_id}
                onValueChange={(v) => campo("tipo_id", v)}
              />
            </Field>
            <Field label="Congregação" obrigatorio erro={erros["congregacao_id"]}>
              <SelectCampo
                opcoes={congregacoes.map((c) => ({ valor: c.id, rotulo: c.nome }))}
                valor={form.congregacao_id}
                onValueChange={(v) => campo("congregacao_id", v)}
              />
            </Field>
          </div>
          <Field label="Nome" obrigatorio erro={erros["nome"]}>
            <TextInput
              value={form.nome}
              onValueChange={(v) => campo("nome", v)}
              placeholder="Ex.: Oração de terça, Ensaio do louvor"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Dia" obrigatorio erro={erros["dia_semana"]}>
              <SelectCampo
                opcoes={DIAS_SEMANA.map((d, i) => ({ valor: String(i), rotulo: d }))}
                valor={form.dia_semana}
                onValueChange={(v) => campo("dia_semana", v)}
              />
            </Field>
            <Field label="Início" obrigatorio erro={erros["hora_inicio"]}>
              <SelectCampo
                opcoes={HORARIOS_ATIVIDADE.map((h) => ({ valor: h, rotulo: h }))}
                valor={form.hora_inicio}
                onValueChange={(v) => campo("hora_inicio", v)}
              />
            </Field>
            <Field label="Término" obrigatorio erro={erros["hora_fim"]}>
              <SelectCampo
                opcoes={HORARIOS_ATIVIDADE.map((h) => ({ valor: h, rotulo: h }))}
                valor={form.hora_fim}
                onValueChange={(v) => campo("hora_fim", v)}
              />
            </Field>
          </div>
          <Field label="Local" dica="Opcional. Ex.: Templo, sala 2.">
            <TextInput value={form.local} onValueChange={(v) => campo("local", v)} />
          </Field>
          <Field label="Descrição" dica="Opcional.">
            <Textarea
              value={form.descricao}
              onChange={(e) => campo("descricao", e.target.value)}
              rows={2}
              className="border-jt-line bg-jt-panel text-sm text-jt-text focus-visible:ring-jt-gold"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Faltas seguidas para alertar"
              erro={erros["faltas"]}
              dica={
                tipoEscolhido
                  ? `Em branco usa o padrão do tipo ${tipoEscolhido.nome}: ${tipoEscolhido.faltas_para_alerta}.`
                  : "Em branco usa o padrão do tipo."
              }
            >
              <TextInput
                type="number"
                min={1}
                max={20}
                inputMode="numeric"
                value={form.faltas}
                onValueChange={(v) => campo("faltas", v)}
                className="w-28"
              />
            </Field>
            <Field label="Situação">
              <div className="inline-flex rounded-full border border-jt-line bg-jt-panel-2 p-1">
                {(
                  [
                    [true, "Ativa"],
                    [false, "Pausada"],
                  ] as const
                ).map(([valor, rotulo]) => (
                  <button
                    key={rotulo}
                    type="button"
                    aria-pressed={form.ativa === valor}
                    onClick={() => campo("ativa", valor)}
                    className={cn(
                      "min-h-8 rounded-full px-4 text-xs font-medium transition",
                      form.ativa === valor
                        ? "bg-jt-blue text-white"
                        : "text-jt-muted hover:text-jt-text",
                    )}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
            </Field>
          </div>
          {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}
        </div>

        <DialogFooter>
          <PillButton variante="ghost" onClick={onFechar}>
            Cancelar
          </PillButton>
          <PillButton disabled={salvar.isPending} onClick={() => salvar.mutate()}>
            {salvar.isPending ? "Salvando…" : editando ? "Salvar alterações" : "Criar atividade"}
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
