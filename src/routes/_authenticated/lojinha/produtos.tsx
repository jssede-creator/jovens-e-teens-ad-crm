import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
import { SelectCampo } from "@/components/crm/campos";
import { FotoProduto, SeloSituacao } from "@/components/crm/lojinha-ui";
import { PageHeader, VazioBloco } from "@/components/crm/pagina";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import { registrarAuditoria } from "@/lib/auditoria";
import { iso } from "@/lib/ebd";
import { mensagemErro } from "@/lib/formato";
import {
  AVISO_MIGRACAO_LOJA,
  CATEGORIAS_LOJA,
  CHAVE_LOJA,
  enviarFotoProduto,
  lerPreco,
  PRESETS_VARIACAO,
  reais,
  removerFotoProduto,
  reservadoPorVariacao,
  SITUACOES,
  situacaoProduto,
  useFotosLoja,
  useProdutos,
  useReservas,
  useVendas,
  type Produto,
  type SituacaoProduto,
} from "@/lib/lojinha";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/lojinha/produtos")({
  head: () => ({
    meta: [
      { title: "Produtos da lojinha — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Cadastro de produtos, tamanhos e estoque da lojinha." },
      { property: "og:title", content: "Produtos da lojinha — AD CRM" },
      { property: "og:description", content: "Produtos e estoque da lojinha." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Produtos,
});

function variacaoPercentual(atual: number, anterior: number): string | null {
  if (anterior <= 0) return null;
  const p = Math.round(((atual - anterior) / anterior) * 100);
  return `${p >= 0 ? "+" : ""}${p}%`;
}

function Indicador({
  rotulo,
  valor,
  comparacao,
  positivo,
}: {
  rotulo: string;
  valor: string;
  comparacao?: string | null;
  positivo?: boolean;
}) {
  return (
    <div className="bg-jt-panel px-4 py-3.5 sm:px-5">
      <p className="text-xs text-jt-muted">{rotulo}</p>
      <p className="num mt-1 font-display text-2xl font-bold text-jt-text">{valor}</p>
      {comparacao ? (
        <p className="mt-0.5 text-[11px] text-jt-muted">
          vs mês passado{" "}
          <span
            className={cn(
              "num rounded px-1 font-medium",
              positivo
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"
                : "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200",
            )}
          >
            {comparacao}
          </span>
        </p>
      ) : (
        <p className="mt-0.5 text-[11px] text-jt-muted">&nbsp;</p>
      )}
    </div>
  );
}

function Produtos() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "lojinha_gerenciar" }, acesso);
  const qc = useQueryClient();
  const produtos = useProdutos(pode);
  const reservas = useReservas(true, pode);
  const agora = new Date();
  const inicioMes = iso(new Date(agora.getFullYear(), agora.getMonth(), 1));
  const inicioAnterior = iso(new Date(agora.getFullYear(), agora.getMonth() - 1, 1));
  const vendas = useVendas(inicioAnterior, pode);
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [situacao, setSituacao] = useState<SituacaoProduto | "">("");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [editando, setEditando] = useState<Produto | "novo" | null>(null);
  const [erroLote, setErroLote] = useState("");
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);

  const todos = useMemo(() => produtos.data ?? [], [produtos.data]);
  const fotos = useFotosLoja(todos.map((p) => p.foto_caminho));
  const reservado = useMemo(() => reservadoPorVariacao(reservas.data), [reservas.data]);

  const indicadores = useMemo(() => {
    const validas = (vendas.data ?? []).filter((v) => !v.cancelada);
    const doMes = validas.filter((v) => v.created_at.slice(0, 10) >= inicioMes);
    const anterior = validas.filter((v) => v.created_at.slice(0, 10) < inicioMes);
    const soma = (l: typeof validas) => l.reduce((s, v) => s + v.total, 0);
    const itens = (l: typeof validas) =>
      l.reduce((s, v) => s + v.itens.reduce((a, i) => a + i.quantidade, 0), 0);
    const vendidosPorProduto = new Map<string, number>();
    for (const v of doMes)
      for (const i of v.itens)
        if (i.produto_id)
          vendidosPorProduto.set(
            i.produto_id,
            (vendidosPorProduto.get(i.produto_id) ?? 0) + i.quantidade,
          );
    const abertas = (reservas.data ?? []).filter(
      (r) => r.status === "pendente" || r.status === "separada",
    );
    return {
      faturamento: soma(doMes),
      faturamentoAnterior: soma(anterior),
      itens: itens(doMes),
      itensAnterior: itens(anterior),
      vendidosPorProduto,
      reservasAbertas: abertas.length,
      valorReservado: abertas.reduce((s, r) => s + Number(r.total), 0),
    };
  }, [vendas.data, reservas.data, inicioMes]);

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Produtos" />
        <Carregando />
      </>
    );
  }
  if (!pode) {
    return (
      <>
        <PageHeader titulo="Produtos" />
        <SemPermissao mensagem="Esta área é da equipe da lojinha. Peça a permissão “Gerenciar lojinha” à liderança." />
      </>
    );
  }
  if (produtos.data === null) {
    return (
      <>
        <PageHeader titulo="Produtos" />
        <VazioBloco>{AVISO_MIGRACAO_LOJA}</VazioBloco>
      </>
    );
  }

  const termo = busca.trim().toLowerCase();
  const lista = todos.filter(
    (p) =>
      (!termo || p.nome.toLowerCase().includes(termo)) &&
      (!categoria || p.categoria === categoria) &&
      (!situacao || situacaoProduto(p) === situacao),
  );
  const todosMarcados = lista.length > 0 && lista.every((p) => selecionados.has(p.id));

  const alternar = (id: string) =>
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });

  const emLote = async (acao: "ativar" | "desativar" | "excluir") => {
    setErroLote("");
    const ids = [...selecionados];
    try {
      if (acao === "excluir") {
        const { error } = await supabase.from("loja_produtos").delete().in("id", ids);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("loja_produtos")
          .update({ ativo: acao === "ativar" })
          .in("id", ids);
        if (error) throw error;
      }
      void registrarAuditoria({
        acao: acao === "excluir" ? "excluir" : acao,
        entidade: "loja_produtos",
        detalhe: `${ids.length} produto(s)`,
      });
      setSelecionados(new Set());
      setConfirmarExcluir(false);
      await qc.invalidateQueries({ queryKey: CHAVE_LOJA });
    } catch (e) {
      setErroLote(mensagemErro(e));
    }
  };

  return (
    <>
      <PageHeader
        titulo="Produtos"
        descricao="O que a lojinha vende, com tamanhos e estoque. Fora do catálogo, o produto some da vitrine mas o histórico de vendas fica."
        acoes={
          <PillButton onClick={() => setEditando("novo")}>
            <Plus className="h-4 w-4" aria-hidden /> Novo produto
          </PillButton>
        }
      />

      {/* Indicadores */}
      <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-jt-line bg-jt-line lg:grid-cols-4">
        <Indicador
          rotulo="Produtos na vitrine"
          valor={String(todos.filter((p) => p.ativo).length)}
        />
        <Indicador
          rotulo="Vendido no mês"
          valor={reais(indicadores.faturamento)}
          comparacao={variacaoPercentual(indicadores.faturamento, indicadores.faturamentoAnterior)}
          positivo={indicadores.faturamento >= indicadores.faturamentoAnterior}
        />
        <Indicador
          rotulo="Itens vendidos no mês"
          valor={String(indicadores.itens)}
          comparacao={variacaoPercentual(indicadores.itens, indicadores.itensAnterior)}
          positivo={indicadores.itens >= indicadores.itensAnterior}
        />
        <Indicador
          rotulo="Reservas abertas"
          valor={String(indicadores.reservasAbertas)}
          comparacao={null}
        />
      </div>

      {/* Ferramentas */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-jt-muted"
            aria-hidden
          />
          <TextInput
            value={busca}
            onValueChange={setBusca}
            placeholder="Buscar produto"
            className="pl-9"
            aria-label="Buscar produto"
          />
        </div>
        <SelectCampo
          className="w-full sm:w-44"
          opcoes={[
            { valor: "", rotulo: "Todas as categorias" },
            ...CATEGORIAS_LOJA.map((c) => ({ valor: c, rotulo: c })),
          ]}
          valor={categoria}
          onValueChange={setCategoria}
        />
        <div className="flex flex-wrap gap-1.5">
          {(["", "estoque", "acabando", "esgotado", "inativo"] as const).map((s) => (
            <button
              key={s || "todas"}
              type="button"
              aria-pressed={situacao === s}
              onClick={() => setSituacao(s)}
              className={cn(
                "h-8 rounded-full border px-3 text-xs font-medium transition",
                situacao === s
                  ? "border-jt-blue bg-jt-blue text-white dark:border-white dark:bg-white dark:text-slate-900"
                  : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
              )}
            >
              {s ? SITUACOES[s].rotulo : "Todas"}
            </button>
          ))}
        </div>
      </div>

      {produtos.isLoading ? (
        <Carregando />
      ) : produtos.error ? (
        <p className="text-sm text-jt-coral">{mensagemErro(produtos.error)}</p>
      ) : todos.length === 0 ? (
        <VazioBloco>
          Nenhum produto ainda. Clique em “Novo produto” para cadastrar a primeira camiseta.
        </VazioBloco>
      ) : (
        <div className="overflow-x-auto rounded-[20px] border border-jt-line bg-jt-panel">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-jt-panel-2/60">
              <tr className="text-left text-xs text-jt-muted">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={todosMarcados}
                    onChange={() =>
                      setSelecionados(todosMarcados ? new Set() : new Set(lista.map((p) => p.id)))
                    }
                    aria-label="Selecionar todos"
                    className="h-4 w-4 accent-jt-blue"
                  />
                </th>
                <th className="px-3 py-3 font-medium">Produto</th>
                <th className="px-3 py-3 font-medium">Categoria</th>
                <th className="px-3 py-3 text-right font-medium">Preço</th>
                <th className="px-3 py-3 text-right font-medium">Vendidos no mês</th>
                <th className="px-3 py-3 font-medium">Estoque</th>
                <th className="px-3 py-3 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-jt-line">
              {lista.map((p) => {
                const marcado = selecionados.has(p.id);
                const total = p.variacoes.reduce((s, v) => s + v.estoque, 0);
                const reservadoTotal = p.variacoes.reduce(
                  (s, v) => s + (reservado.get(v.id) ?? 0),
                  0,
                );
                return (
                  <tr
                    key={p.id}
                    className={cn(
                      "cursor-pointer transition",
                      marcado
                        ? "bg-jt-gold/[0.06] shadow-[inset_3px_0_0_var(--jt-gold)]"
                        : "hover:bg-jt-panel-2/50",
                    )}
                    onClick={() => setEditando(p)}
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() => alternar(p.id)}
                        aria-label={`Selecionar ${p.nome}`}
                        className="h-4 w-4 accent-jt-blue"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <FotoProduto
                          url={p.foto_caminho ? fotos.data?.get(p.foto_caminho) : undefined}
                          nome={p.nome}
                          categoria={p.categoria}
                          className="h-10 w-10 shrink-0 rounded-lg"
                          iconeClasse="h-4 w-4"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-jt-text">{p.nome}</p>
                          <p className="truncate text-xs text-jt-muted">
                            {p.variacoes.map((v) => `${v.nome} ${v.estoque}`).join(" · ") ||
                              "Sem tamanhos"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-jt-muted">{p.categoria}</td>
                    <td className="num px-3 py-3 text-right text-jt-text">{reais(p.preco)}</td>
                    <td className="num px-3 py-3 text-right text-jt-text">
                      {indicadores.vendidosPorProduto.get(p.id) ?? 0}
                    </td>
                    <td className="num px-3 py-3 text-jt-text">
                      {total}
                      {reservadoTotal > 0 ? (
                        <span className="ml-1.5 text-xs text-jt-muted">
                          ({reservadoTotal} reservado{reservadoTotal === 1 ? "" : "s"})
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      <SeloSituacao situacao={situacaoProduto(p)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {lista.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-jt-muted">
              Nenhum produto neste filtro.
            </p>
          ) : null}
        </div>
      )}

      {/* Barra de seleção */}
      {selecionados.size > 0 ? (
        <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-jt-line bg-jt-panel px-3 py-2 shadow-xl">
          <span className="px-1 text-sm text-jt-text">
            <span className="num font-semibold">{selecionados.size}</span> selecionado
            {selecionados.size === 1 ? "" : "s"}
          </span>
          {confirmarExcluir ? (
            <>
              <span className="text-xs text-jt-muted">Excluir de vez?</span>
              <PillButton
                variante="outline"
                className="h-8 border-jt-coral px-3 text-jt-coral"
                onClick={() => void emLote("excluir")}
              >
                Excluir
              </PillButton>
              <PillButton
                variante="ghost"
                className="h-8 px-3"
                onClick={() => setConfirmarExcluir(false)}
              >
                Cancelar
              </PillButton>
            </>
          ) : (
            <>
              <PillButton
                variante="outline"
                className="h-8 px-3"
                onClick={() => void emLote("desativar")}
              >
                Tirar da vitrine
              </PillButton>
              <PillButton
                variante="outline"
                className="h-8 px-3"
                onClick={() => void emLote("ativar")}
              >
                Voltar à vitrine
              </PillButton>
              <PillButton
                variante="outline"
                className="h-8 px-3 text-jt-coral"
                onClick={() => setConfirmarExcluir(true)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Excluir
              </PillButton>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setSelecionados(new Set());
              setConfirmarExcluir(false);
            }}
            className="grid h-8 w-8 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2"
            aria-label="Limpar seleção"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
          {erroLote ? <p className="w-full px-1 text-xs text-jt-coral">{erroLote}</p> : null}
        </div>
      ) : null}

      {editando ? (
        <ProdutoDialog
          produto={editando === "novo" ? null : editando}
          fotoUrl={
            editando !== "novo" && editando.foto_caminho
              ? fotos.data?.get(editando.foto_caminho)
              : undefined
          }
          reservado={reservado}
          onFechar={() => setEditando(null)}
        />
      ) : null}
    </>
  );
}

type LinhaVariacao = { id?: string; nome: string; estoque: string; minimo: string };

function ProdutoDialog({
  produto,
  fotoUrl,
  reservado,
  onFechar,
}: {
  produto: Produto | null;
  fotoUrl: string | undefined;
  reservado: Map<string, number>;
  onFechar: () => void;
}) {
  const qc = useQueryClient();
  const [nome, setNome] = useState(produto?.nome ?? "");
  const [categoria, setCategoria] = useState<string>(produto?.categoria ?? "Camiseta");
  const [preco, setPreco] = useState(produto ? produto.preco.toFixed(2).replace(".", ",") : "");
  const [descricao, setDescricao] = useState(produto?.descricao ?? "");
  const [ativo, setAtivo] = useState(produto?.ativo ?? true);
  const [linhas, setLinhas] = useState<LinhaVariacao[]>(
    produto?.variacoes.length
      ? produto.variacoes.map((v) => ({
          id: v.id,
          nome: v.nome,
          estoque: String(v.estoque),
          minimo: String(v.estoque_minimo),
        }))
      : PRESETS_VARIACAO[1]!.nomes.map((n) => ({ nome: n, estoque: "0", minimo: "2" })),
  );
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [removerFoto, setRemoverFoto] = useState(false);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const removidas = (produto?.variacoes ?? []).filter((v) => !linhas.some((l) => l.id === v.id));
  const removidaComReserva = removidas.find((v) => (reservado.get(v.id) ?? 0) > 0);

  const aplicarPreset = (nomes: string[]) => {
    setLinhas((atual) =>
      nomes.map(
        (n) =>
          atual.find((l) => l.nome.toLowerCase() === n.toLowerCase()) ?? {
            nome: n,
            estoque: "0",
            minimo: "2",
          },
      ),
    );
  };
  const mudarLinha = (i: number, campos: Partial<LinhaVariacao>) =>
    setLinhas((atual) => atual.map((l, j) => (j === i ? { ...l, ...campos } : l)));
  const mover = (i: number, d: -1 | 1) =>
    setLinhas((atual) => {
      const j = i + d;
      if (j < 0 || j >= atual.length) return atual;
      const novo = [...atual];
      [novo[i], novo[j]] = [novo[j]!, novo[i]!];
      return novo;
    });

  const salvar = async () => {
    setErro("");
    const valor = lerPreco(preco);
    const limpas = linhas.map((l) => ({ ...l, nome: l.nome.trim() }));
    if (nome.trim().length < 2) return setErro("Escreva o nome do produto.");
    if (!Number.isFinite(valor) || valor < 0) return setErro("Preço inválido. Ex.: 45,00");
    if (limpas.length === 0) return setErro("Inclua pelo menos um tamanho (ou “Único”).");
    if (limpas.some((l) => !l.nome)) return setErro("Dê um nome a cada tamanho.");
    if (new Set(limpas.map((l) => l.nome.toLowerCase())).size !== limpas.length)
      return setErro("Há tamanhos repetidos.");
    const numeros = limpas.map((l) => ({
      ...l,
      e: Number.parseInt(l.estoque || "0", 10),
      m: Number.parseInt(l.minimo || "0", 10),
    }));
    if (numeros.some((l) => !Number.isInteger(l.e) || l.e < 0 || !Number.isInteger(l.m) || l.m < 0))
      return setErro("Estoque e mínimo precisam ser números inteiros, a partir de 0.");
    for (const l of numeros) {
      const r = l.id ? (reservado.get(l.id) ?? 0) : 0;
      if (l.e < r)
        return setErro(
          `O tamanho ${l.nome} tem ${r} reservado(s): o estoque não pode ficar abaixo disso.`,
        );
    }
    if (removidaComReserva)
      return setErro(
        `O tamanho ${removidaComReserva.nome} tem reservas abertas. Entregue ou cancele antes de remover.`,
      );

    setSalvando(true);
    try {
      const dados = {
        nome: nome.trim(),
        categoria,
        preco: Math.round(valor * 100) / 100,
        descricao: descricao.trim() || null,
        ativo,
      };
      let id = produto?.id;
      if (id) {
        const { error } = await supabase.from("loja_produtos").update(dados).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("loja_produtos")
          .insert(dados)
          .select("id")
          .single();
        if (error) throw error;
        id = data.id;
      }

      // Variações: remove as que saíram, atualiza as existentes, cria as novas.
      if (removidas.length) {
        const { error } = await supabase
          .from("loja_variacoes")
          .delete()
          .in(
            "id",
            removidas.map((v) => v.id),
          );
        if (error) throw error;
      }
      for (const [ordem, l] of numeros.entries()) {
        const campos = { nome: l.nome, estoque: l.e, estoque_minimo: l.m, ordem };
        const { error } = l.id
          ? await supabase.from("loja_variacoes").update(campos).eq("id", l.id)
          : await supabase.from("loja_variacoes").insert({ ...campos, produto_id: id });
        if (error) throw error;
      }

      // Foto
      if (arquivo) {
        const caminho = await enviarFotoProduto(id, arquivo);
        const { error } = await supabase
          .from("loja_produtos")
          .update({ foto_caminho: caminho })
          .eq("id", id);
        if (error) throw error;
        if (produto?.foto_caminho) await removerFotoProduto(produto.foto_caminho);
      } else if (removerFoto && produto?.foto_caminho) {
        await supabase.from("loja_produtos").update({ foto_caminho: null }).eq("id", id);
        await removerFotoProduto(produto.foto_caminho);
      }

      void registrarAuditoria({
        acao: produto ? "editar" : "criar",
        entidade: "loja_produtos",
        entidadeId: id,
        detalhe: `${dados.nome} · ${numeros.map((l) => `${l.nome}:${l.e}`).join(" ")}`,
      });
      await qc.invalidateQueries({ queryKey: CHAVE_LOJA });
      onFechar();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  };

  const fotoMostrada = previa ?? (removerFoto ? null : fotoUrl);

  return (
    <Dialog open onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display">
            {produto ? "Editar produto" : "Novo produto"}
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            O estoque é por tamanho. Quando um tamanho chega no mínimo, o produto aparece como
            “Acabando”.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-4">
          <label className="group relative block h-28 w-28 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-dashed border-jt-line">
            <FotoProduto
              url={fotoMostrada}
              nome={nome || "Produto"}
              categoria={categoria}
              className="h-full w-full"
              iconeClasse="h-8 w-8"
            />
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/55 py-1 text-[11px] text-white opacity-90 group-hover:opacity-100">
              <ImagePlus className="h-3 w-3" aria-hidden /> {fotoMostrada ? "Trocar" : "Foto"}
            </span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setArquivo(f);
                setRemoverFoto(false);
                setPrevia(URL.createObjectURL(f));
              }}
            />
          </label>
          <div className="min-w-0 flex-1 space-y-3">
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Nome</span>
              <TextInput
                value={nome}
                maxLength={80}
                onValueChange={setNome}
                placeholder="Camiseta Jovens 2027"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Categoria</span>
                <SelectCampo
                  opcoes={CATEGORIAS_LOJA.map((c) => ({ valor: c, rotulo: c }))}
                  valor={categoria}
                  onValueChange={setCategoria}
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Preço (R$)</span>
                <TextInput
                  value={preco}
                  inputMode="decimal"
                  onValueChange={setPreco}
                  placeholder="45,00"
                />
              </label>
            </div>
          </div>
        </div>
        {fotoMostrada ? (
          <button
            type="button"
            onClick={() => {
              setArquivo(null);
              setPrevia(null);
              setRemoverFoto(true);
            }}
            className="-mt-2 self-start text-xs text-jt-coral hover:underline"
          >
            Remover foto
          </button>
        ) : null}

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Descrição</span>
          <textarea
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            maxLength={300}
            rows={2}
            placeholder="Tecido, cor, detalhes (opcional)"
            className="w-full rounded-lg border border-jt-line bg-jt-panel px-3 py-2 text-base text-jt-text sm:text-sm"
          />
        </label>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-sm font-medium">Tamanhos e estoque</span>
            {PRESETS_VARIACAO.map((p) => (
              <button
                key={p.rotulo}
                type="button"
                onClick={() => aplicarPreset(p.nomes)}
                className="rounded-full border border-jt-line px-2.5 py-1 text-[11px] text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
              >
                {p.rotulo}
              </button>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border border-jt-line">
            <div className="grid grid-cols-[1fr_88px_88px_76px] gap-2 bg-jt-panel-2/60 px-3 py-2 text-[11px] font-medium text-jt-muted">
              <span>Tamanho</span>
              <span>Estoque</span>
              <span>Mínimo</span>
              <span />
            </div>
            {linhas.map((l, i) => {
              const r = l.id ? (reservado.get(l.id) ?? 0) : 0;
              return (
                <div
                  key={l.id ?? `nova-${i}`}
                  className="grid grid-cols-[1fr_88px_88px_76px] items-center gap-2 border-t border-jt-line px-3 py-2"
                >
                  <div>
                    <TextInput
                      value={l.nome}
                      maxLength={30}
                      onValueChange={(v) => mudarLinha(i, { nome: v })}
                      className="h-9"
                      aria-label="Tamanho"
                    />
                    {r > 0 ? (
                      <p className="mt-0.5 text-[10px] text-jt-muted">{r} reservado(s)</p>
                    ) : null}
                  </div>
                  <TextInput
                    value={l.estoque}
                    inputMode="numeric"
                    onValueChange={(v) => mudarLinha(i, { estoque: v.replace(/\D/g, "") })}
                    className="num h-9"
                    aria-label={`Estoque do ${l.nome}`}
                  />
                  <TextInput
                    value={l.minimo}
                    inputMode="numeric"
                    onValueChange={(v) => mudarLinha(i, { minimo: v.replace(/\D/g, "") })}
                    className="num h-9"
                    aria-label={`Estoque mínimo do ${l.nome}`}
                  />
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => mover(i, -1)}
                      disabled={i === 0}
                      className="grid h-7 w-6 place-items-center text-jt-muted hover:text-jt-text disabled:opacity-30"
                      aria-label="Subir"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => mover(i, 1)}
                      disabled={i === linhas.length - 1}
                      className="grid h-7 w-6 place-items-center text-jt-muted hover:text-jt-text disabled:opacity-30"
                      aria-label="Descer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinhas((atual) => atual.filter((_, j) => j !== i))}
                      className="grid h-7 w-6 place-items-center text-jt-muted hover:text-jt-coral"
                      aria-label={`Remover ${l.nome}`}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setLinhas((a) => [...a, { nome: "", estoque: "0", minimo: "2" }])}
              className="flex w-full items-center gap-1.5 border-t border-jt-line px-3 py-2 text-xs text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden /> Adicionar tamanho ou cor
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={ativo}
            onChange={(e) => setAtivo(e.target.checked)}
            className="h-4 w-4 accent-jt-blue"
          />
          Mostrar na vitrine (membros veem e reservam)
        </label>

        {erro ? <p className="text-sm text-jt-coral">{erro}</p> : null}
        <div className="flex flex-wrap gap-2">
          <PillButton onClick={() => void salvar()} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </PillButton>
          <PillButton variante="ghost" onClick={onFechar}>
            Cancelar
          </PillButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
