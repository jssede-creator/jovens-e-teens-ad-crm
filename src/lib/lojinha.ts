import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

/**
 * Lojinha do ministério. Todos com conta veem o catálogo e reservam; quem
 * tem "lojinha_gerenciar" cadastra produtos, cuida do estoque, entrega as
 * reservas e registra as vendas. O CRM não cobra: só registra o pagamento.
 */

export const CATEGORIAS_LOJA = ["Camiseta", "Blusa", "Boné", "Caneca", "Bóton", "Outro"] as const;

export const PRESETS_VARIACAO: { rotulo: string; nomes: string[] }[] = [
  { rotulo: "Tamanho único", nomes: ["Único"] },
  { rotulo: "P ao GG", nomes: ["P", "M", "G", "GG"] },
  { rotulo: "PP ao XG", nomes: ["PP", "P", "M", "G", "GG", "XG"] },
  { rotulo: "Infantil", nomes: ["2", "4", "6", "8", "10", "12", "14"] },
];

export const FORMAS_PAGAMENTO = [
  { valor: "pix", rotulo: "Pix" },
  { valor: "dinheiro", rotulo: "Dinheiro" },
  { valor: "cartao", rotulo: "Cartão" },
  { valor: "outro", rotulo: "Outro" },
] as const;

export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number]["valor"];

export function rotuloForma(f: string): string {
  return FORMAS_PAGAMENTO.find((x) => x.valor === f)?.rotulo ?? f;
}

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export function reais(valor: number | string | null | undefined): string {
  return moeda.format(Number(valor ?? 0));
}

/** "35,90" ou "35.90" → 35.9; vazio ou inválido → NaN. */
export function lerPreco(texto: string): number {
  const limpo = texto.replace(/[^0-9,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "");
  return Number(limpo.replace(",", "."));
}

export type StatusReserva = "pendente" | "separada" | "entregue" | "cancelada";

export const STATUS_RESERVA: Record<
  StatusReserva,
  { rotulo: string; classe: string; ajuda: string }
> = {
  pendente: {
    rotulo: "Reservado",
    classe: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
    ajuda: "A equipe da lojinha vai separar seus itens.",
  },
  separada: {
    rotulo: "Pronto para retirar",
    classe: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200",
    ajuda: "Seus itens estão separados. Retire e pague com a equipe da lojinha.",
  },
  entregue: {
    rotulo: "Entregue",
    classe: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
    ajuda: "Retirado e pago.",
  },
  cancelada: {
    rotulo: "Cancelado",
    classe: "bg-jt-panel-2 text-jt-muted",
    ajuda: "Esta reserva foi cancelada.",
  },
};

export type VariacaoCatalogo = { id: string; nome: string; disponivel: number };
export type ProdutoCatalogo = {
  id: string;
  nome: string;
  descricao: string | null;
  categoria: string;
  preco: number;
  foto_caminho: string | null;
  variacoes: VariacaoCatalogo[];
};

export type ItemReserva = {
  id: string;
  variacao_id: string;
  quantidade: number;
  preco_unit: number;
  produto: string;
  variacao: string;
  foto_caminho: string | null;
};
export type Reserva = {
  id: string;
  nome: string;
  observacao: string | null;
  status: StatusReserva;
  total: number;
  created_at: string;
  atualizado_em: string;
  itens: ItemReserva[];
};

export type Variacao = {
  id: string;
  produto_id: string;
  nome: string;
  estoque: number;
  estoque_minimo: number;
  ordem: number;
};
export type Produto = {
  id: string;
  nome: string;
  descricao: string | null;
  categoria: string;
  preco: number;
  foto_caminho: string | null;
  ativo: boolean;
  created_at: string;
  variacoes: Variacao[];
};

export type SituacaoProduto = "estoque" | "acabando" | "esgotado" | "inativo";
export const SITUACOES: Record<SituacaoProduto, { rotulo: string; classe: string }> = {
  estoque: {
    rotulo: "Em estoque",
    classe: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
  },
  acabando: {
    rotulo: "Acabando",
    classe: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  },
  esgotado: {
    rotulo: "Esgotado",
    classe: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200",
  },
  inativo: { rotulo: "Fora do catálogo", classe: "bg-jt-panel-2 text-jt-muted" },
};

export function situacaoProduto(p: Produto): SituacaoProduto {
  if (!p.ativo) return "inativo";
  const total = p.variacoes.reduce((s, v) => s + v.estoque, 0);
  if (total === 0) return "esgotado";
  if (p.variacoes.some((v) => v.estoque <= v.estoque_minimo)) return "acabando";
  return "estoque";
}

export const CHAVE_LOJA = ["lojinha"];

export function lojaAusente(e: unknown): boolean {
  const codigo = (e as { code?: string } | null)?.code ?? "";
  return ["42P01", "PGRST205", "PGRST204", "PGRST202", "42883"].includes(codigo);
}

export const AVISO_MIGRACAO_LOJA =
  "A Lojinha ainda não existe no banco. Peça para aplicar a migração lojinha.";

export function useCatalogo(habilitado = true) {
  return useQuery({
    queryKey: [...CHAVE_LOJA, "catalogo"],
    enabled: habilitado,
    queryFn: async (): Promise<ProdutoCatalogo[] | null> => {
      const { data, error } = await supabase.rpc("loja_catalogo");
      if (error) {
        if (lojaAusente(error)) return null;
        throw error;
      }
      return (data as unknown as ProdutoCatalogo[]) ?? [];
    },
  });
}

export function useReservas(todas: boolean, habilitado = true) {
  return useQuery({
    queryKey: [...CHAVE_LOJA, "reservas", todas],
    enabled: habilitado,
    queryFn: async (): Promise<Reserva[] | null> => {
      const { data, error } = await supabase.rpc("loja_reservas_listar", { _todas: todas });
      if (error) {
        if (lojaAusente(error)) return null;
        throw error;
      }
      return (data as unknown as Reserva[]) ?? [];
    },
  });
}

function useInvalidarLoja() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: CHAVE_LOJA });
}

export function useReservar() {
  const invalidar = useInvalidarLoja();
  return useMutation({
    mutationFn: async (a: {
      itens: { variacao_id: string; quantidade: number }[];
      observacao: string;
    }) => {
      const { data, error } = await supabase.rpc("loja_reservar", {
        _itens: a.itens as unknown as Json,
        _observacao: a.observacao,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidar,
  });
}

export function useStatusReserva() {
  const invalidar = useInvalidarLoja();
  return useMutation({
    mutationFn: async (a: { id: string; status: "pendente" | "separada" | "cancelada" }) => {
      const { error } = await supabase.rpc("loja_reserva_status", {
        _id: a.id,
        _status: a.status,
      });
      if (error) throw error;
    },
    onSuccess: invalidar,
  });
}

export function useRegistrarVenda() {
  const invalidar = useInvalidarLoja();
  return useMutation({
    mutationFn: async (a: {
      itens: { variacao_id: string; quantidade: number }[];
      forma: FormaPagamento;
      comprador: string;
      reservaId: string | null;
    }) => {
      const { data, error } = await supabase.rpc("loja_registrar_venda", {
        _itens: a.itens as unknown as Json,
        _forma: a.forma,
        _comprador: a.comprador,
        _reserva_id: a.reservaId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidar,
  });
}

export function useCancelarVenda() {
  const invalidar = useInvalidarLoja();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("loja_cancelar_venda", { _id: id });
      if (error) throw error;
    },
    onSuccess: invalidar,
  });
}

/** Produtos com variações, para a equipe (inclui os fora do catálogo). */
export function useProdutos(habilitado: boolean) {
  return useQuery({
    queryKey: [...CHAVE_LOJA, "produtos"],
    enabled: habilitado,
    queryFn: async (): Promise<Produto[] | null> => {
      const [produtos, variacoes] = await Promise.all([
        supabase.from("loja_produtos").select("*").order("nome"),
        supabase.from("loja_variacoes").select("*").order("ordem"),
      ]);
      if (produtos.error) {
        if (lojaAusente(produtos.error)) return null;
        throw produtos.error;
      }
      if (variacoes.error) throw variacoes.error;
      const porProduto = new Map<string, Variacao[]>();
      for (const v of variacoes.data ?? []) {
        porProduto.set(v.produto_id, [...(porProduto.get(v.produto_id) ?? []), v]);
      }
      return (produtos.data ?? []).map((p) => ({
        ...p,
        preco: Number(p.preco),
        variacoes: porProduto.get(p.id) ?? [],
      }));
    },
  });
}

export type ItemVenda = {
  id: string;
  venda_id: string;
  produto_id: string | null;
  produto_nome: string;
  variacao_nome: string;
  quantidade: number;
  preco_unit: number;
};
export type Venda = {
  id: string;
  origem: string;
  comprador_nome: string | null;
  forma_pagamento: string;
  total: number;
  vendido_por_nome: string | null;
  cancelada: boolean;
  created_at: string;
  itens: ItemVenda[];
};

/** Vendas desde uma data (ISO), com os itens. */
export function useVendas(desde: string, habilitado: boolean) {
  return useQuery({
    queryKey: [...CHAVE_LOJA, "vendas", desde],
    enabled: habilitado,
    queryFn: async (): Promise<Venda[] | null> => {
      const { data, error } = await supabase
        .from("loja_vendas")
        .select(
          "id, origem, comprador_nome, forma_pagamento, total, vendido_por_nome, cancelada, created_at",
        )
        .gte("created_at", desde)
        .order("created_at", { ascending: false });
      if (error) {
        if (lojaAusente(error)) return null;
        throw error;
      }
      const ids = (data ?? []).map((v) => v.id);
      const itens = ids.length
        ? await supabase
            .from("loja_venda_itens")
            .select("id, venda_id, produto_id, produto_nome, variacao_nome, quantidade, preco_unit")
            .in("venda_id", ids)
        : { data: [], error: null };
      if (itens.error) throw itens.error;
      const porVenda = new Map<string, ItemVenda[]>();
      for (const i of itens.data ?? []) {
        porVenda.set(i.venda_id, [
          ...(porVenda.get(i.venda_id) ?? []),
          { ...i, preco_unit: Number(i.preco_unit) },
        ]);
      }
      return (data ?? []).map((v) => ({
        ...v,
        total: Number(v.total),
        itens: porVenda.get(v.id) ?? [],
      }));
    },
  });
}

// Fotos ------------------------------------------------------------------------
export const BUCKET_LOJA = "lojinha";
const TAMANHO_MAXIMO_FOTO = 3 * 1024 * 1024;

export async function enviarFotoProduto(produtoId: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/"))
    throw new Error("Envie um arquivo de imagem (JPG, PNG ou WEBP).");
  if (file.size > TAMANHO_MAXIMO_FOTO) throw new Error("A imagem passa de 3 MB. Envie uma menor.");
  const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const caminho = `produtos/${produtoId}-${Date.now()}.${ext || "jpg"}`;
  const { error } = await supabase.storage
    .from(BUCKET_LOJA)
    .upload(caminho, file, { contentType: file.type, cacheControl: "3600" });
  if (error) throw error;
  return caminho;
}

export async function removerFotoProduto(caminho: string) {
  await supabase.storage.from(BUCKET_LOJA).remove([caminho]);
}

/** URLs assinadas das fotos (mapa caminho → URL). */
export function useFotosLoja(caminhos: (string | null | undefined)[]) {
  const lista = [...new Set(caminhos.filter((c): c is string => Boolean(c)))].sort();
  return useQuery({
    queryKey: [...CHAVE_LOJA, "fotos", lista],
    enabled: lista.length > 0,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(BUCKET_LOJA)
        .createSignedUrls(lista, 60 * 60);
      if (error) throw error;
      const mapa = new Map<string, string>();
      for (const d of data ?? []) if (d.path && d.signedUrl) mapa.set(d.path, d.signedUrl);
      return mapa;
    },
  });
}

/** Quanto de cada variação está preso em reservas abertas. */
export function reservadoPorVariacao(reservas: Reserva[] | null | undefined): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const r of reservas ?? []) {
    if (r.status !== "pendente" && r.status !== "separada") continue;
    for (const i of r.itens) mapa.set(i.variacao_id, (mapa.get(i.variacao_id) ?? 0) + i.quantidade);
  }
  return mapa;
}
