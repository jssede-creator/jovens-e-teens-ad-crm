import { createFileRoute } from "@tanstack/react-router";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton } from "@/components/cadastro/ui";
import { FotoProduto, SeloReserva } from "@/components/crm/lojinha-ui";
import { PageHeader, VazioBloco } from "@/components/crm/pagina";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Carregando } from "@/components/sem-permissao";
import { registrarAuditoria } from "@/lib/auditoria";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import {
  AVISO_MIGRACAO_LOJA,
  reais,
  STATUS_RESERVA,
  useCatalogo,
  useFotosLoja,
  useReservar,
  useReservas,
  useStatusReserva,
  type ProdutoCatalogo,
  type Reserva,
} from "@/lib/lojinha";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/lojinha/catalogo")({
  head: () => ({
    meta: [
      { title: "Lojinha — AD CRM | Jovens e Teens AD" },
      {
        name: "description",
        content: "Camisetas, bonés, canecas e mais. Reserve e retire na lojinha.",
      },
      { property: "og:title", content: "Lojinha — AD CRM" },
      { property: "og:description", content: "Produtos do ministério para reservar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Catalogo,
});

type ItemSacola = {
  variacaoId: string;
  produto: ProdutoCatalogo;
  variacao: string;
  quantidade: number;
};

function Catalogo() {
  const catalogo = useCatalogo();
  const minhas = useReservas(false);
  const reservar = useReservar();
  const [categoria, setCategoria] = useState("");
  const [sacola, setSacola] = useState<ItemSacola[]>([]);
  const [sacolaAberta, setSacolaAberta] = useState(false);
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState(false);

  const produtos = useMemo(() => catalogo.data ?? [], [catalogo.data]);
  const fotos = useFotosLoja([
    ...produtos.map((p) => p.foto_caminho),
    ...(minhas.data ?? []).flatMap((r) => r.itens.map((i) => i.foto_caminho)),
  ]);
  const categorias = [...new Set(produtos.map((p) => p.categoria))];
  const lista = categoria ? produtos.filter((p) => p.categoria === categoria) : produtos;
  const qtdSacola = sacola.reduce((s, i) => s + i.quantidade, 0);
  const totalSacola = sacola.reduce((s, i) => s + i.quantidade * Number(i.produto.preco), 0);

  if (catalogo.isLoading) {
    return (
      <>
        <PageHeader titulo="Lojinha" />
        <Carregando />
      </>
    );
  }
  if (catalogo.data === null) {
    return (
      <>
        <PageHeader titulo="Lojinha" />
        <VazioBloco>{AVISO_MIGRACAO_LOJA}</VazioBloco>
      </>
    );
  }

  const adicionar = (produto: ProdutoCatalogo, variacaoId: string, quantidade: number) => {
    const variacao = produto.variacoes.find((v) => v.id === variacaoId);
    if (!variacao) return;
    setSucesso(false);
    setSacola((atual) => {
      const existente = atual.find((i) => i.variacaoId === variacaoId);
      if (existente) {
        return atual.map((i) =>
          i.variacaoId === variacaoId
            ? { ...i, quantidade: Math.min(i.quantidade + quantidade, variacao.disponivel) }
            : i,
        );
      }
      return [...atual, { variacaoId, produto, variacao: variacao.nome, quantidade }];
    });
  };

  const enviar = () => {
    setErro("");
    reservar.mutate(
      {
        itens: sacola.map((i) => ({ variacao_id: i.variacaoId, quantidade: i.quantidade })),
        observacao,
      },
      {
        onSuccess: (id) => {
          void registrarAuditoria({
            acao: "reservou",
            entidade: "loja_reservas",
            entidadeId: id ?? null,
            detalhe: `${qtdSacola} item(ns) · ${reais(totalSacola)}`,
          });
          setSacola([]);
          setObservacao("");
          setSucesso(true);
        },
        onError: (e) => setErro(mensagemErro(e)),
      },
    );
  };

  return (
    <>
      <PageHeader
        titulo="Lojinha"
        descricao="Camisetas, bonés, canecas e mais do ministério. Reserve aqui e retire com a equipe da lojinha: o pagamento é na retirada."
      />

      {categorias.length > 1 ? (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {["", ...categorias].map((c) => (
            <button
              key={c || "todas"}
              type="button"
              aria-pressed={categoria === c}
              onClick={() => setCategoria(c)}
              className={cn(
                "h-8 rounded-full border px-3.5 text-xs font-medium transition",
                categoria === c
                  ? "border-jt-blue bg-jt-blue text-white dark:border-white dark:bg-white dark:text-slate-900"
                  : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
              )}
            >
              {c || "Tudo"}
            </button>
          ))}
        </div>
      ) : null}

      {catalogo.error ? (
        <p className="text-sm text-jt-coral">{mensagemErro(catalogo.error)}</p>
      ) : lista.length === 0 ? (
        <VazioBloco>Nenhum produto na lojinha por enquanto. Volte em breve!</VazioBloco>
      ) : (
        <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {lista.map((p) => (
            <CartaoProduto
              key={p.id}
              produto={p}
              foto={p.foto_caminho ? fotos.data?.get(p.foto_caminho) : undefined}
              naSacola={(vid) => sacola.find((i) => i.variacaoId === vid)?.quantidade ?? 0}
              onAdicionar={adicionar}
            />
          ))}
        </ul>
      )}

      <MinhasReservas reservas={minhas.data ?? []} fotos={fotos.data} />

      {/* Botão flutuante da sacola */}
      {qtdSacola > 0 || sucesso ? (
        <button
          type="button"
          onClick={() => setSacolaAberta(true)}
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-30 inline-flex items-center gap-2.5 rounded-full bg-jt-blue px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:brightness-110 dark:bg-white dark:text-slate-900"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden />
          {qtdSacola > 0 ? (
            <>
              Sacola · <span className="num">{qtdSacola}</span> · {reais(totalSacola)}
            </>
          ) : (
            "Reserva enviada"
          )}
        </button>
      ) : null}

      <Dialog open={sacolaAberta} onOpenChange={setSacolaAberta}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display">
              <ShoppingBag className="h-5 w-5" aria-hidden /> Sua sacola
            </DialogTitle>
            <DialogDescription className="text-jt-muted">
              Ao reservar, os itens ficam guardados para você. Pague na retirada, com a equipe da
              lojinha.
            </DialogDescription>
          </DialogHeader>

          {sucesso && sacola.length === 0 ? (
            <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
              Reserva enviada! Acompanhe em “Minhas reservas”, logo abaixo do catálogo. Quando
              estiver separada, aparece “Pronto para retirar”.
            </div>
          ) : sacola.length === 0 ? (
            <p className="text-sm text-jt-muted">A sacola está vazia.</p>
          ) : (
            <>
              <ul className="divide-y divide-jt-line">
                {sacola.map((i) => {
                  const max =
                    i.produto.variacoes.find((v) => v.id === i.variacaoId)?.disponivel ?? 0;
                  return (
                    <li key={i.variacaoId} className="flex items-center gap-3 py-3">
                      <FotoProduto
                        url={
                          i.produto.foto_caminho
                            ? fotos.data?.get(i.produto.foto_caminho)
                            : undefined
                        }
                        nome={i.produto.nome}
                        categoria={i.produto.categoria}
                        className="h-12 w-12 shrink-0 rounded-lg"
                        iconeClasse="h-5 w-5"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{i.produto.nome}</p>
                        <p className="text-xs text-jt-muted">
                          {i.variacao} · {reais(i.produto.preco)}
                        </p>
                      </div>
                      <Contador
                        valor={i.quantidade}
                        max={max}
                        onChange={(q) =>
                          setSacola((atual) =>
                            q === 0
                              ? atual.filter((x) => x.variacaoId !== i.variacaoId)
                              : atual.map((x) =>
                                  x.variacaoId === i.variacaoId ? { ...x, quantidade: q } : x,
                                ),
                          )
                        }
                        permitirZero
                      />
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-baseline justify-between border-t border-jt-line pt-3">
                <span className="text-sm text-jt-muted">Total</span>
                <span className="num font-display text-xl font-bold">{reais(totalSacola)}</span>
              </div>
              <textarea
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder="Observação para a lojinha (opcional). Ex.: retiro no domingo."
                className="w-full rounded-lg border border-jt-line bg-jt-panel px-3 py-2 text-base text-jt-text sm:text-sm"
              />
              {erro ? <p className="text-sm text-jt-coral">{erro}</p> : null}
              <PillButton onClick={enviar} disabled={reservar.isPending} className="w-full">
                {reservar.isPending ? "Reservando…" : "Reservar"}
              </PillButton>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Contador({
  valor,
  max,
  onChange,
  permitirZero,
}: {
  valor: number;
  max: number;
  onChange: (v: number) => void;
  permitirZero?: boolean;
}) {
  const minimo = permitirZero ? 0 : 1;
  return (
    <div className="inline-flex items-center rounded-full border border-jt-line">
      <button
        type="button"
        onClick={() => onChange(Math.max(minimo, valor - 1))}
        disabled={valor <= minimo}
        className="grid h-9 w-9 place-items-center rounded-full text-jt-muted hover:text-jt-text disabled:opacity-40"
        aria-label={valor === 1 && permitirZero ? "Tirar da sacola" : "Diminuir"}
      >
        {valor === 1 && permitirZero ? (
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
        ) : (
          <Minus className="h-3.5 w-3.5" aria-hidden />
        )}
      </button>
      <span className="num w-6 text-center text-sm font-medium">{valor}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, valor + 1))}
        disabled={valor >= max}
        className="grid h-9 w-9 place-items-center rounded-full text-jt-muted hover:text-jt-text disabled:opacity-40"
        aria-label="Aumentar"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}

function CartaoProduto({
  produto: p,
  foto,
  naSacola,
  onAdicionar,
}: {
  produto: ProdutoCatalogo;
  foto: string | undefined;
  naSacola: (variacaoId: string) => number;
  onAdicionar: (p: ProdutoCatalogo, variacaoId: string, quantidade: number) => void;
}) {
  const disponiveis = p.variacoes.filter((v) => v.disponivel - naSacola(v.id) > 0);
  const unica = p.variacoes.length === 1;
  const [escolhida, setEscolhida] = useState<string>(unica ? (p.variacoes[0]?.id ?? "") : "");
  const [qtd, setQtd] = useState(1);
  const esgotado = p.variacoes.every((v) => v.disponivel <= 0);
  const restante = escolhida
    ? (p.variacoes.find((v) => v.id === escolhida)?.disponivel ?? 0) - naSacola(escolhida)
    : 0;

  return (
    <li className="flex flex-col overflow-hidden rounded-[20px] border border-jt-line bg-jt-panel">
      <div className="relative">
        <FotoProduto
          url={foto}
          nome={p.nome}
          categoria={p.categoria}
          className="aspect-[4/3] w-full"
          iconeClasse="h-12 w-12"
        />
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-black/60 dark:text-slate-100">
          {p.categoria}
        </span>
        {esgotado ? (
          <span className="absolute inset-0 grid place-items-center bg-white/60 text-sm font-semibold text-slate-800 backdrop-blur-[1px] dark:bg-black/50 dark:text-white">
            Esgotado
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-jt-text">{p.nome}</h3>
          <p className="num shrink-0 font-display text-base font-bold text-jt-text">
            {reais(p.preco)}
          </p>
        </div>
        {p.descricao ? (
          <p className="mt-1 line-clamp-2 text-xs text-jt-muted">{p.descricao}</p>
        ) : null}

        {!unica && !esgotado ? (
          <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tamanho">
            {p.variacoes.map((v) => {
              const livre = v.disponivel - naSacola(v.id);
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={escolhida === v.id}
                  disabled={livre <= 0}
                  onClick={() => {
                    setEscolhida(v.id);
                    setQtd(1);
                  }}
                  className={cn(
                    "min-w-10 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                    escolhida === v.id
                      ? "border-jt-blue bg-jt-blue text-white dark:border-white dark:bg-white dark:text-slate-900"
                      : "border-jt-line text-jt-text hover:bg-jt-panel-2",
                    livre <= 0 && "cursor-not-allowed text-jt-muted line-through opacity-50",
                  )}
                  title={livre <= 0 ? "Esgotado" : `${livre} disponível(is)`}
                >
                  {v.nome}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="mt-auto flex items-center gap-2 pt-4">
          {!esgotado ? (
            <>
              <Contador valor={qtd} max={Math.max(1, restante)} onChange={setQtd} />
              <PillButton
                className="flex-1"
                disabled={!escolhida || restante <= 0 || disponiveis.length === 0}
                onClick={() => {
                  onAdicionar(p, escolhida, Math.min(qtd, restante));
                  setQtd(1);
                }}
              >
                {!escolhida ? "Escolha o tamanho" : restante <= 0 ? "Já na sacola" : "Adicionar"}
              </PillButton>
            </>
          ) : (
            <p className="text-xs text-jt-muted">Sem estoque agora. Volte em breve.</p>
          )}
        </div>
      </div>
    </li>
  );
}

function MinhasReservas({
  reservas,
  fotos,
}: {
  reservas: Reserva[];
  fotos: Map<string, string> | undefined;
}) {
  const status = useStatusReserva();
  const [erro, setErro] = useState("");
  if (reservas.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-display text-base font-semibold text-jt-text">Minhas reservas</h2>
      {erro ? <p className="mb-2 text-sm text-jt-coral">{erro}</p> : null}
      <ul className="grid gap-3 md:grid-cols-2">
        {reservas.map((r) => {
          const aberta = r.status === "pendente" || r.status === "separada";
          return (
            <li
              key={r.id}
              className={cn(
                "rounded-[20px] border bg-jt-panel p-4",
                r.status === "separada"
                  ? "border-sky-300 dark:border-sky-400/50"
                  : "border-jt-line",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <SeloReserva status={r.status} />
                <span className="text-xs text-jt-muted">{dataParaBR(r.created_at)}</span>
                <span className="num ml-auto font-semibold text-jt-text">{reais(r.total)}</span>
              </div>
              <p className="mt-2 text-xs text-jt-muted">{STATUS_RESERVA[r.status].ajuda}</p>
              <ul className="mt-3 space-y-2">
                {r.itens.map((i) => (
                  <li key={i.id} className="flex items-center gap-2.5 text-sm">
                    <FotoProduto
                      url={i.foto_caminho ? fotos?.get(i.foto_caminho) : undefined}
                      nome={i.produto}
                      categoria=""
                      className="h-9 w-9 shrink-0 rounded-md"
                      iconeClasse="h-4 w-4"
                    />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="num">{i.quantidade}×</span> {i.produto}{" "}
                      <span className="text-jt-muted">({i.variacao})</span>
                    </span>
                  </li>
                ))}
              </ul>
              {aberta ? (
                <button
                  type="button"
                  disabled={status.isPending}
                  onClick={() => {
                    setErro("");
                    status.mutate(
                      { id: r.id, status: "cancelada" },
                      { onError: (e) => setErro(mensagemErro(e)) },
                    );
                  }}
                  className="mt-3 text-xs text-jt-coral hover:underline"
                >
                  Cancelar reserva
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
