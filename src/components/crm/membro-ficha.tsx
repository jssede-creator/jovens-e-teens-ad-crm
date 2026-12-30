import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Download,
  FileText,
  FileImage,
  FileSpreadsheet,
  Lock,
  NotebookPen,
  Paperclip,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";

import { Field, PillButton, TextInput } from "@/components/cadastro/ui";
import { DataCampo, SelectCampo } from "@/components/crm/campos";
import { AvatarIniciais } from "@/components/crm/pagina";
import { supabase } from "@/integrations/supabase/client";
import { registrarAuditoria } from "@/lib/auditoria";
import { iniciais } from "@/lib/ebd";
import { dataHoraBR, mensagemErro, tamanhoArquivo } from "@/lib/formato";
import {
  BUCKET_DOCUMENTOS,
  CARGOS,
  TAMANHO_MAXIMO_DOCUMENTO,
  caminhoDocumento,
  cargoValido,
  nomeDaSessao,
  tabelaAusente,
  urlDocumento,
  type Ministerio,
} from "@/lib/membros";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Vida ministerial                                                    */
/* ------------------------------------------------------------------ */

export function MinisterioCampos({
  valor,
  onChange,
  indisponivel,
}: {
  valor: Ministerio;
  onChange: (m: Ministerio) => void;
  indisponivel: boolean;
}) {
  if (indisponivel) return <AvisoMigracao />;

  const sexo = valor.sexo === "M" || valor.sexo === "F" ? valor.sexo : null;
  const opcoesCargo = sexo ? CARGOS[sexo] : [];
  const mudar = (parcial: Partial<Ministerio>) => {
    const proximo = { ...valor, ...parcial };
    if (!cargoValido(proximo.sexo, proximo.cargo)) {
      proximo.cargo = "";
      proximo.data_consagracao = "";
    }
    onChange(proximo);
  };
  const anoAtual = new Date().getFullYear();

  return (
    <div className="space-y-5">
      <Field label="Sexo" dica="Define os cargos disponíveis.">
        <div role="radiogroup" aria-label="Sexo" className="grid grid-cols-2 gap-2 sm:max-w-xs">
          {(
            [
              ["M", "Masculino"],
              ["F", "Feminino"],
            ] as const
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={valor.sexo === v}
              onClick={() => mudar({ sexo: valor.sexo === v ? "" : v })}
              className={cn(
                "h-10 rounded-lg border text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold",
                valor.sexo === v
                  ? "border-jt-blue bg-jt-blue text-white"
                  : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
              )}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Batismo nas águas">
          <DataCampo
            valor={valor.data_batismo_aguas}
            onValueChange={(v) => mudar({ data_batismo_aguas: v })}
            placeholder="Ainda não batizado"
            anoInicial={1940}
            anoFinal={anoAtual}
          />
        </Field>
        <Field label="Batismo com o Espírito Santo">
          <DataCampo
            valor={valor.data_batismo_espirito}
            onValueChange={(v) => mudar({ data_batismo_espirito: v })}
            placeholder="Ainda não batizado"
            anoInicial={1940}
            anoFinal={anoAtual}
          />
        </Field>
      </div>

      <div className="rounded-xl border border-jt-line p-4">
        <p className="text-sm font-medium text-jt-text">Cargo ministerial</p>
        <p className="mb-3 text-xs text-jt-muted">
          {sexo
            ? "Deixe em branco para quem não tem cargo."
            : "Escolha o sexo acima para ver os cargos."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cargo">
            <SelectCampo
              opcoes={[...opcoesCargo]}
              valor={valor.cargo}
              onValueChange={(v) => mudar({ cargo: v })}
              placeholder="Sem cargo"
              disabled={!sexo}
            />
          </Field>
          <Field label="Consagrado em">
            {valor.cargo ? (
              <DataCampo
                valor={valor.data_consagracao}
                onValueChange={(v) => mudar({ data_consagracao: v })}
                placeholder="Data da consagração"
                anoInicial={1950}
                anoFinal={anoAtual}
              />
            ) : (
              <div className="flex h-10 items-center rounded-lg border border-dashed border-jt-line px-3 text-sm text-jt-muted">
                Sem cargo
              </div>
            )}
          </Field>
        </div>
        {valor.cargo ? (
          <button
            type="button"
            onClick={() => mudar({ cargo: "", data_consagracao: "" })}
            className="mt-3 text-xs text-jt-muted underline-offset-2 hover:text-jt-text hover:underline"
          >
            Remover cargo
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AvisoMigracao() {
  return (
    <div className="rounded-xl border border-dashed border-jt-line p-6 text-center">
      <p className="text-sm font-medium text-jt-text">Esta parte ainda não está no banco.</p>
      <p className="mx-auto mt-1 max-w-sm text-xs text-jt-muted">
        Peça ao administrador para aplicar a migração “membros_ficha” no Supabase. Os dados pessoais
        continuam funcionando normalmente.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Anotações                                                           */
/* ------------------------------------------------------------------ */

type Anotacao = {
  id: string;
  titulo: string;
  corpo: string;
  autor_id: string | null;
  autor_nome: string;
  created_at: string;
  updated_at: string;
};

export const chaveAnotacoes = (cadastroId: string) => ["membro-anotacoes", cadastroId];

export function useAnotacoes(cadastroId: string | null) {
  return useQuery({
    queryKey: chaveAnotacoes(cadastroId ?? ""),
    enabled: Boolean(cadastroId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("membro_anotacoes")
        .select("id, titulo, corpo, autor_id, autor_nome, created_at, updated_at")
        .eq("cadastro_id", cadastroId!)
        .order("created_at", { ascending: false });
      if (error) {
        if (tabelaAusente(error)) return null;
        throw error;
      }
      return (data ?? []) as Anotacao[];
    },
  });
}

const quando = (iso: string) =>
  formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR });

export function AnotacoesPainel({
  cadastroId,
  nomeMembro,
  podeEscrever,
  isAdmin,
  usuarioId,
}: {
  cadastroId: string;
  nomeMembro: string;
  podeEscrever: boolean;
  isAdmin: boolean;
  usuarioId: string | null;
}) {
  const queryClient = useQueryClient();
  const consulta = useAnotacoes(cadastroId);
  const [titulo, setTitulo] = useState("");
  const [corpo, setCorpo] = useState("");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  const limpar = () => {
    setTitulo("");
    setCorpo("");
    setEditandoId(null);
    setErro("");
  };

  const salvar = useMutation({
    mutationFn: async () => {
      const t = titulo.trim();
      if (!t) throw new Error("titulo");
      if (editandoId) {
        const { error } = await supabase
          .from("membro_anotacoes")
          .update({ titulo: t, corpo: corpo.trim() })
          .eq("id", editandoId);
        if (error) throw error;
        return;
      }
      const sessao = await nomeDaSessao();
      const { error } = await supabase.from("membro_anotacoes").insert({
        cadastro_id: cadastroId,
        titulo: t,
        corpo: corpo.trim(),
        autor_id: sessao.id,
        autor_nome: sessao.nome,
      });
      if (error) throw error;
      await registrarAuditoria({
        acao: "anotou",
        entidade: "cadastro",
        entidadeId: cadastroId,
        // Só o nome: o conteúdo da anotação é sigiloso e o histórico é visto por outras contas.
        detalhe: nomeMembro,
      });
    },
    onSuccess: async () => {
      limpar();
      await queryClient.invalidateQueries({ queryKey: chaveAnotacoes(cadastroId) });
    },
    onError: (e) =>
      setErro((e as Error).message === "titulo" ? "Dê um título à anotação." : mensagemErro(e)),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("membro_anotacoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chaveAnotacoes(cadastroId) }),
    onError: (e) => setErro(mensagemErro(e)),
  });

  if (consulta.data === null) return <AvisoMigracao />;
  const lista = consulta.data ?? [];

  return (
    <div className="space-y-5">
      <p className="flex items-start gap-2 text-xs text-jt-muted">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Sigiloso: só quem tem a permissão “Ver anotações pastorais” lê estas anotações. O membro não
        vê.
      </p>
      {podeEscrever ? (
        <div className="rounded-xl border border-jt-line bg-jt-panel-2/60 p-3">
          <TextInput
            value={titulo}
            onValueChange={setTitulo}
            placeholder="Título (ex.: conversa após o culto de jovens)"
            aria-label="Título da anotação"
            className="border-transparent bg-transparent px-1 font-medium focus-visible:ring-0"
          />
          <textarea
            value={corpo}
            onChange={(e) => setCorpo(e.target.value)}
            rows={3}
            placeholder="O que aconteceu, pedidos de oração, próximos passos…"
            aria-label="Texto da anotação"
            className="mt-1 w-full resize-y rounded-lg border border-jt-line bg-jt-panel p-3 text-sm text-jt-text placeholder:text-jt-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold"
          />
          {erro ? <p className="mt-1 text-xs text-jt-coral">{erro}</p> : null}
          <div className="mt-2 flex items-center justify-end gap-2">
            {editandoId || titulo || corpo ? (
              <PillButton variante="ghost" className="h-8 px-3 text-[13px]" onClick={limpar}>
                Cancelar
              </PillButton>
            ) : null}
            <PillButton
              className="h-8 px-4 text-[13px]"
              onClick={() => salvar.mutate()}
              disabled={salvar.isPending || !titulo.trim()}
            >
              {salvar.isPending
                ? "Salvando…"
                : editandoId
                  ? "Salvar anotação"
                  : "Adicionar anotação"}
            </PillButton>
          </div>
        </div>
      ) : null}

      {consulta.isLoading ? (
        <p className="py-6 text-center text-sm text-jt-muted">Carregando anotações…</p>
      ) : lista.length === 0 ? (
        <div className="py-8 text-center">
          <NotebookPen className="mx-auto h-6 w-6 text-jt-muted" aria-hidden />
          <p className="mt-2 text-sm text-jt-text">Nenhuma anotação sobre {nomeMembro} ainda.</p>
          <p className="text-xs text-jt-muted">
            Registre visitas, conversas e pedidos de oração para a liderança acompanhar.
          </p>
        </div>
      ) : (
        <ol className="relative space-y-4 border-l border-jt-line pl-5">
          {lista.map((a) => {
            const podeMexer = isAdmin || (usuarioId !== null && a.autor_id === usuarioId);
            const editada = a.updated_at.slice(0, 19) !== a.created_at.slice(0, 19);
            return (
              <li key={a.id} className="relative">
                <span className="absolute -left-[27px] top-0.5">
                  <AvatarIniciais texto={iniciais(a.autor_nome || "?")} tamanho="sm" />
                </span>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-sm font-semibold text-jt-text">{a.titulo}</p>
                  <time
                    dateTime={a.created_at}
                    title={dataHoraBR(a.created_at)}
                    className="text-xs text-jt-muted"
                  >
                    {quando(a.created_at)}
                  </time>
                </div>
                <p className="text-xs text-jt-muted">
                  {a.autor_nome || "—"}
                  {editada ? " (editada)" : ""}
                </p>
                {a.corpo ? (
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-jt-text">
                    {a.corpo}
                  </p>
                ) : null}
                {podeMexer && podeEscrever ? (
                  <div className="mt-1.5 flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditandoId(a.id);
                        setTitulo(a.titulo);
                        setCorpo(a.corpo);
                        setErro("");
                      }}
                      className="inline-flex items-center gap-1 text-xs text-jt-muted hover:text-jt-text"
                    >
                      <Pencil className="h-3 w-3" aria-hidden /> Editar
                    </button>
                    <button
                      type="button"
                      disabled={excluir.isPending}
                      onClick={() => {
                        if (window.confirm(`Apagar a anotação “${a.titulo}”?`)) {
                          excluir.mutate(a.id);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs text-jt-muted hover:text-jt-coral"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden /> Apagar
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Documentos                                                          */
/* ------------------------------------------------------------------ */

type Documento = {
  id: string;
  nome: string;
  caminho: string;
  tamanho: number;
  tipo_mime: string | null;
  enviado_por_nome: string;
  created_at: string;
};

export const chaveDocumentos = (cadastroId: string) => ["membro-documentos", cadastroId];

export function useDocumentos(cadastroId: string | null) {
  return useQuery({
    queryKey: chaveDocumentos(cadastroId ?? ""),
    enabled: Boolean(cadastroId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("membro_documentos")
        .select("id, nome, caminho, tamanho, tipo_mime, enviado_por_nome, created_at")
        .eq("cadastro_id", cadastroId!)
        .order("created_at", { ascending: false });
      if (error) {
        if (tabelaAusente(error)) return null;
        throw error;
      }
      return (data ?? []) as Documento[];
    },
  });
}

function IconeDocumento({ mime }: { mime: string | null }) {
  const Icone = mime?.startsWith("image/")
    ? FileImage
    : /sheet|excel|csv/.test(mime ?? "")
      ? FileSpreadsheet
      : FileText;
  return (
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-jt-panel-2 text-jt-muted">
      <Icone className="h-4 w-4" aria-hidden />
    </div>
  );
}

export function DocumentosPainel({
  cadastroId,
  nomeMembro,
  podeEnviar,
}: {
  cadastroId: string;
  nomeMembro: string;
  podeEnviar: boolean;
}) {
  const queryClient = useQueryClient();
  const consulta = useDocumentos(cadastroId);
  const entrada = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState("");
  const [arrastando, setArrastando] = useState(false);

  const enviar = useMutation({
    mutationFn: async (arquivos: File[]) => {
      const sessao = await nomeDaSessao();
      for (const file of arquivos) {
        if (file.size > TAMANHO_MAXIMO_DOCUMENTO) {
          throw new Error(`grande:${file.name}`);
        }
        const caminho = caminhoDocumento(cadastroId, file.name);
        const up = await supabase.storage.from(BUCKET_DOCUMENTOS).upload(caminho, file, {
          contentType: file.type || "application/octet-stream",
        });
        if (up.error) throw up.error;
        const { error } = await supabase.from("membro_documentos").insert({
          cadastro_id: cadastroId,
          nome: file.name,
          caminho,
          tamanho: file.size,
          tipo_mime: file.type || null,
          enviado_por: sessao.id,
          enviado_por_nome: sessao.nome,
        });
        if (error) {
          await supabase.storage.from(BUCKET_DOCUMENTOS).remove([caminho]);
          throw error;
        }
      }
      await registrarAuditoria({
        acao: "anexou documento",
        entidade: "cadastro",
        entidadeId: cadastroId,
        detalhe: `${nomeMembro}: ${arquivos.map((a) => a.name).join(", ")}`,
      });
    },
    onSuccess: async () => {
      setErro("");
      await queryClient.invalidateQueries({ queryKey: chaveDocumentos(cadastroId) });
    },
    onError: async (e) => {
      const msg = (e as Error).message ?? "";
      setErro(
        msg.startsWith("grande:")
          ? `“${msg.slice(7)}” passa de 10 MB. Envie um arquivo menor.`
          : /bucket not found/i.test(msg)
            ? "O espaço de documentos ainda não existe. Peça ao administrador para aplicar a migração “membros_ficha”."
            : mensagemErro(e),
      );
      await queryClient.invalidateQueries({ queryKey: chaveDocumentos(cadastroId) });
    },
  });

  const excluir = useMutation({
    mutationFn: async (doc: Documento) => {
      const { error } = await supabase.from("membro_documentos").delete().eq("id", doc.id);
      if (error) throw error;
      await supabase.storage.from(BUCKET_DOCUMENTOS).remove([doc.caminho]);
      await registrarAuditoria({
        acao: "removeu documento",
        entidade: "cadastro",
        entidadeId: cadastroId,
        detalhe: `${nomeMembro}: ${doc.nome}`,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chaveDocumentos(cadastroId) }),
    onError: (e) => setErro(mensagemErro(e)),
  });

  const abrir = async (doc: Documento, baixar: boolean) => {
    try {
      const url = await urlDocumento(doc.caminho, baixar ? doc.nome : undefined);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setErro(mensagemErro(e));
    }
  };

  if (consulta.data === null) return <AvisoMigracao />;
  const lista = consulta.data ?? [];

  return (
    <div className="space-y-4">
      {podeEnviar ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastando(false);
            const arquivos = [...e.dataTransfer.files];
            if (arquivos.length) enviar.mutate(arquivos);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-center transition",
            arrastando ? "border-jt-gold bg-jt-gold/5" : "border-jt-line",
          )}
        >
          <Upload className="h-5 w-5 text-jt-muted" aria-hidden />
          <p className="text-sm text-jt-text">
            Arraste arquivos aqui ou{" "}
            <button
              type="button"
              onClick={() => entrada.current?.click()}
              className="font-medium text-jt-gold hover:underline"
              disabled={enviar.isPending}
            >
              escolha no computador
            </button>
          </p>
          <p className="text-xs text-jt-muted">
            Certidão de batismo, carta de recomendação, autorização dos pais… até 10 MB cada.
          </p>
          {enviar.isPending ? <p className="text-xs text-jt-muted">Enviando…</p> : null}
          <input
            ref={entrada}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const arquivos = [...(e.target.files ?? [])];
              if (arquivos.length) enviar.mutate(arquivos);
              e.target.value = "";
            }}
          />
        </div>
      ) : null}

      {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}

      {consulta.isLoading ? (
        <p className="py-6 text-center text-sm text-jt-muted">Carregando documentos…</p>
      ) : lista.length === 0 ? (
        <div className="py-6 text-center">
          <Paperclip className="mx-auto h-6 w-6 text-jt-muted" aria-hidden />
          <p className="mt-2 text-sm text-jt-text">Nenhum documento anexado.</p>
        </div>
      ) : (
        <ul className="divide-y divide-jt-line rounded-xl border border-jt-line">
          {lista.map((doc) => (
            <li key={doc.id} className="flex items-center gap-3 px-3 py-2.5">
              <IconeDocumento mime={doc.tipo_mime} />
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => abrir(doc, false)}
                  className="block max-w-full truncate text-left text-sm font-medium text-jt-text hover:underline"
                >
                  {doc.nome}
                </button>
                <p className="truncate text-xs text-jt-muted">
                  {tamanhoArquivo(doc.tamanho)}, enviado por {doc.enviado_por_nome || "—"}{" "}
                  {quando(doc.created_at)}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Baixar ${doc.nome}`}
                title="Baixar"
                onClick={() => abrir(doc, true)}
                className="grid h-8 w-8 place-items-center rounded-full text-jt-muted transition hover:bg-jt-panel-2 hover:text-jt-text"
              >
                <Download className="h-4 w-4" aria-hidden />
              </button>
              {podeEnviar ? (
                <button
                  type="button"
                  aria-label={`Remover ${doc.nome}`}
                  title="Remover"
                  disabled={excluir.isPending}
                  onClick={() => {
                    if (window.confirm(`Remover “${doc.nome}”?`)) excluir.mutate(doc);
                  }}
                  className="grid h-8 w-8 place-items-center rounded-full text-jt-muted transition hover:bg-jt-panel-2 hover:text-jt-coral"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
