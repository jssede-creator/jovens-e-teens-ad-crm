import { createFileRoute } from "@tanstack/react-router";
import { Minus, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
import { SelectCampo } from "@/components/crm/campos";
import { FotoProduto, SeloReserva } from "@/components/crm/lojinha-ui";
import { PageHeader, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { registrarAuditoria } from "@/lib/auditoria";
import { iso } from "@/lib/ebd";
import { dataHoraBR, mensagemErro } from "@/lib/formato";
import {
  AVISO_MIGRACAO_LOJA,
  FORMAS_PAGAMENTO,
  reais,
  reservadoPorVariacao,
  rotuloForma,
  useCancelarVenda,
  useFotosLoja,
  useProdutos,
  useRegistrarVenda,
  useReservas,
  useStatusReserva,
  useVendas,
  type FormaPagamento,
  type Produto,
  type Reserva,
} from "@/lib/lojinha";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/lojinha/vendas")({
  head: () => ({
    meta: [
      { title: "Vendas da lojinha — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Reservas para entregar, caixa e histórico de vendas." },
      { property: "og:title", content: "Vendas da lojinha — AD CRM" },
      { property: "og:description", content: "Caixa e reservas da lojinha." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Vendas,
});

type Aba = "reservas" | "caixa" | "historico";

function EscolhaPagamento({
  valor,
  onChange,
}: {
  valor: FormaPagamento | "";
  onChange: (f: FormaPagamento) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Forma de pagamento">
      {FORMAS_PAGAMENTO.map((f) => (
        <button
          key={f.valor}
          type="button"
          role="radio"
          aria-checked={valor === f.valor}
          onClick={() => onChange(f.valor)}
          className={cn(
            "h-9 rounded-full border px-3.5 text-sm transition",
            valor === f.valor
              ? "border-jt-blue bg-jt-blue text-white dark:border-white dark:bg-white dark:text-slate-900"
              : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
          )}
        >
          {f.rotulo}
        </button>
      ))}
    </div>
  );
}

function Vendas() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "lojinha_gerenciar" }, acesso);
  const reservas = useReservas(true, pode);
  const [aba, setAba] = useState<Aba>("reservas");

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Vendas" />
        <Carregando />
      </>
    );
  }
  if (!pode) {
    return (
      <>
        <PageHeader titulo="Vendas" />
        <SemPermissao mensagem="Esta área é da equipe da lojinha. Peça a permissão “Gerenciar lojinha” à liderança." />
      </>
    );
  }
  if (reservas.data === null) {
    return (
      <>
        <PageHeader titulo="Vendas" />
        <VazioBloco>{AVISO_MIGRACAO_LOJA}</VazioBloco>
      </>
    );
  }

  const abertas = (reservas.data ?? []).filter(
    (r) => r.status === "pendente" || r.status === "separada",
  );

  return (
    <>
      <PageHeader
        titulo="Vendas"
        descricao="Entregue as reservas, venda no balcão e acompanhe o que entrou. Cada venda baixa o estoque; cancelar devolve."
      />

      <div className="mb-5 flex flex-wrap gap-3 border-b border-jt-line">
        {(
          [
            ["reservas", "Reservas para entregar", abertas.length],
            ["caixa", "Caixa", null],
            ["historico", "Histórico", null],
          ] as const
        ).map(([chave, rotulo, n]) => (
          <button
            key={chave}
            type="button"
            onClick={() => setAba(chave)}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-1 pb-2.5 text-sm transition",
              aba === chave
                ? "border-jt-blue font-medium text-jt-text dark:border-white"
                : "border-transparent text-jt-muted hover:text-jt-text",
            )}
          >
            {rotulo}
            {n ? (
              <span className="num rounded-full bg-jt-coral px-1.5 text-[11px] font-semibold text-white">
                {n}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {aba === "reservas" ? (
        reservas.isLoading ? (
          <Carregando />
        ) : abertas.length === 0 ? (
          <VazioBloco>Nenhuma reserva esperando. Quando alguém reservar, aparece aqui.</VazioBloco>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {abertas.map((r) => (
              <CartaoReserva key={r.id} reserva={r} />
            ))}
          </ul>
        )
      ) : aba === "caixa" ? (
        <Caixa reservas={reservas.data ?? []} onVendeu={() => setAba("historico")} />
      ) : (
        <Historico />
      )}
    </>
  );
}

function CartaoReserva({ reserva: r }: { reserva: Reserva }) {
  const status = useStatusReserva();
  const vender = useRegistrarVenda();
  const [entregando, setEntregando] = useState(false);
  const [forma, setForma] = useState<FormaPagamento | "">("");
  const [erro, setErro] = useState("");
  const falhou = (e: unknown) => setErro(mensagemErro(e));

  return (
    <li
      className={cn(
        "rounded-[20px] border bg-jt-panel p-4",
        r.status === "separada" ? "border-sky-300 dark:border-sky-400/50" : "border-jt-line",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium text-jt-text">{r.nome}</p>
        <SeloReserva status={r.status} />
        <span className="num ml-auto font-semibold text-jt-text">{reais(r.total)}</span>
      </div>
      <p className="mt-0.5 text-xs text-jt-muted">Reservado em {dataHoraBR(r.created_at)}</p>
      <ul className="mt-3 space-y-1 text-sm">
        {r.itens.map((i) => (
          <li key={i.id} className="flex justify-between gap-2">
            <span className="min-w-0 truncate">
              <span className="num font-medium">{i.quantidade}×</span> {i.produto}{" "}
              <span className="text-jt-muted">({i.variacao})</span>
            </span>
            <span className="num shrink-0 text-jt-muted">{reais(i.quantidade * i.preco_unit)}</span>
          </li>
        ))}
      </ul>
      {r.observacao ? (
        <p className="mt-2 rounded-lg bg-jt-panel-2/70 px-3 py-2 text-xs text-jt-muted">
          “{r.observacao}”
        </p>
      ) : null}

      {entregando ? (
        <div className="mt-3 space-y-3 rounded-xl border border-jt-line p-3">
          <p className="text-sm font-medium">Como pagou?</p>
          <EscolhaPagamento valor={forma} onChange={setForma} />
          <div className="flex flex-wrap gap-2">
            <PillButton
              disabled={!forma || vender.isPending}
              onClick={() =>
                forma &&
                vender.mutate(
                  { itens: [], forma, comprador: r.nome, reservaId: r.id },
                  {
                    onError: falhou,
                    onSuccess: (id) =>
                      void registrarAuditoria({
                        acao: "vendeu",
                        entidade: "loja_vendas",
                        entidadeId: id ?? null,
                        detalhe: `Reserva de ${r.nome} · ${reais(r.total)} · ${rotuloForma(forma)}`,
                      }),
                  },
                )
              }
            >
              {vender.isPending ? "Registrando…" : `Receber ${reais(r.total)} e entregar`}
            </PillButton>
            <PillButton variante="ghost" onClick={() => setEntregando(false)}>
              Voltar
            </PillButton>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {r.status === "pendente" ? (
            <PillButton
              variante="outline"
              disabled={status.isPending}
              onClick={() => status.mutate({ id: r.id, status: "separada" }, { onError: falhou })}
            >
              Separei os itens
            </PillButton>
          ) : null}
          <PillButton onClick={() => setEntregando(true)}>Entregar e receber</PillButton>
          <button
            type="button"
            disabled={status.isPending}
            onClick={() => status.mutate({ id: r.id, status: "cancelada" }, { onError: falhou })}
            className="ml-auto text-xs text-jt-coral hover:underline"
          >
            Cancelar reserva
          </button>
        </div>
      )}
      {erro ? <p className="mt-2 text-xs text-jt-coral">{erro}</p> : null}
    </li>
  );
}

type ItemCaixa = { variacaoId: string; produto: Produto; variacao: string; quantidade: number };

function Caixa({ reservas, onVendeu }: { reservas: Reserva[]; onVendeu: () => void }) {
  const produtos = useProdutos(true);
  const vender = useRegistrarVenda();
  const [busca, setBusca] = useState("");
  const [carrinho, setCarrinho] = useState<ItemCaixa[]>([]);
  const [comprador, setComprador] = useState("");
  const [forma, setForma] = useState<FormaPagamento | "">("");
  const [erro, setErro] = useState("");

  const ativos = useMemo(() => (produtos.data ?? []).filter((p) => p.ativo), [produtos.data]);
  const fotos = useFotosLoja(ativos.map((p) => p.foto_caminho));
  const reservado = useMemo(() => reservadoPorVariacao(reservas), [reservas]);
  const termo = busca.trim().toLowerCase();
  const lista = ativos.filter((p) => !termo || p.nome.toLowerCase().includes(termo));
  const noCarrinho = (vid: string) => carrinho.find((i) => i.variacaoId === vid)?.quantidade ?? 0;
  const livre = (p: Produto, vid: string) => {
    const v = p.variacoes.find((x) => x.id === vid);
    return v ? v.estoque - (reservado.get(vid) ?? 0) - noCarrinho(vid) : 0;
  };
  const total = carrinho.reduce((s, i) => s + i.quantidade * i.produto.preco, 0);

  const mudar = (vid: string, delta: number) =>
    setCarrinho((atual) =>
      atual
        .map((i) => (i.variacaoId === vid ? { ...i, quantidade: i.quantidade + delta } : i))
        .filter((i) => i.quantidade > 0),
    );

  const registrar = () => {
    setErro("");
    if (!forma) return setErro("Escolha a forma de pagamento.");
    vender.mutate(
      {
        itens: carrinho.map((i) => ({ variacao_id: i.variacaoId, quantidade: i.quantidade })),
        forma,
        comprador,
        reservaId: null,
      },
      {
        onSuccess: (id) => {
          void registrarAuditoria({
            acao: "vendeu",
            entidade: "loja_vendas",
            entidadeId: id ?? null,
            detalhe: `Balcão · ${reais(total)} · ${rotuloForma(forma)}`,
          });
          setCarrinho([]);
          setComprador("");
          setForma("");
          onVendeu();
        },
        onError: (e) => setErro(mensagemErro(e)),
      },
    );
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div>
        <div className="relative mb-3 w-full sm:w-72">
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
        {produtos.isLoading ? (
          <Carregando />
        ) : lista.length === 0 ? (
          <VazioBloco>Nenhum produto na vitrine. Cadastre em Lojinha › Produtos.</VazioBloco>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {lista.map((p) => (
              <li key={p.id} className="rounded-[18px] border border-jt-line bg-jt-panel p-3">
                <div className="flex items-center gap-3">
                  <FotoProduto
                    url={p.foto_caminho ? fotos.data?.get(p.foto_caminho) : undefined}
                    nome={p.nome}
                    categoria={p.categoria}
                    className="h-12 w-12 shrink-0 rounded-lg"
                    iconeClasse="h-5 w-5"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-jt-text">{p.nome}</p>
                    <p className="num text-xs text-jt-muted">{reais(p.preco)}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {p.variacoes.map((v) => {
                    const resta = livre(p, v.id);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={resta <= 0}
                        onClick={() =>
                          setCarrinho((atual) =>
                            atual.some((i) => i.variacaoId === v.id)
                              ? atual.map((i) =>
                                  i.variacaoId === v.id
                                    ? { ...i, quantidade: i.quantidade + 1 }
                                    : i,
                                )
                              : [
                                  ...atual,
                                  { variacaoId: v.id, produto: p, variacao: v.nome, quantidade: 1 },
                                ],
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-jt-line px-2 py-1 text-xs text-jt-text transition hover:border-jt-blue hover:bg-jt-panel-2 disabled:cursor-not-allowed disabled:opacity-40"
                        title={`${Math.max(resta, 0)} livre(s) — o reservado não entra`}
                      >
                        {v.nome}
                        <span className="num text-[10px] text-jt-muted">{Math.max(resta, 0)}</span>
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <aside className="rounded-[20px] border border-jt-line bg-jt-panel p-4 lg:sticky lg:top-4">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold">
          <ShoppingCart className="h-4 w-4" aria-hidden /> Venda no balcão
        </h2>
        {carrinho.length === 0 ? (
          <p className="mt-3 rounded-xl bg-jt-panel-2/60 px-4 py-6 text-center text-xs text-jt-muted">
            Toque num tamanho ao lado para adicionar.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-jt-line">
            {carrinho.map((i) => (
              <li key={i.variacaoId} className="flex items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {i.produto.nome} <span className="text-jt-muted">({i.variacao})</span>
                </span>
                <button
                  type="button"
                  onClick={() => mudar(i.variacaoId, -1)}
                  className="grid h-7 w-7 place-items-center rounded-full border border-jt-line text-jt-muted hover:text-jt-text"
                  aria-label="Diminuir"
                >
                  {i.quantidade === 1 ? (
                    <Trash2 className="h-3 w-3" aria-hidden />
                  ) : (
                    <Minus className="h-3 w-3" aria-hidden />
                  )}
                </button>
                <span className="num w-5 text-center">{i.quantidade}</span>
                <button
                  type="button"
                  onClick={() => mudar(i.variacaoId, 1)}
                  disabled={livre(i.produto, i.variacaoId) <= 0}
                  className="grid h-7 w-7 place-items-center rounded-full border border-jt-line text-jt-muted hover:text-jt-text disabled:opacity-40"
                  aria-label="Aumentar"
                >
                  <Plus className="h-3 w-3" aria-hidden />
                </button>
                <span className="num w-20 text-right">{reais(i.quantidade * i.produto.preco)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex items-baseline justify-between border-t border-jt-line pt-3">
          <span className="text-sm text-jt-muted">Total</span>
          <span className="num font-display text-2xl font-bold">{reais(total)}</span>
        </div>
        <div className="mt-3 space-y-3">
          <TextInput
            value={comprador}
            onValueChange={setComprador}
            maxLength={120}
            placeholder="Nome de quem comprou (opcional)"
            aria-label="Nome de quem comprou"
          />
          <EscolhaPagamento valor={forma} onChange={setForma} />
          {erro ? <p className="text-sm text-jt-coral">{erro}</p> : null}
          <PillButton
            className="w-full"
            disabled={carrinho.length === 0 || vender.isPending}
            onClick={registrar}
          >
            {vender.isPending ? "Registrando…" : `Registrar venda de ${reais(total)}`}
          </PillButton>
        </div>
      </aside>
    </div>
  );
}

const PERIODOS = [
  { valor: "7", rotulo: "Últimos 7 dias" },
  { valor: "mes", rotulo: "Este mês" },
  { valor: "30", rotulo: "Últimos 30 dias" },
  { valor: "90", rotulo: "Últimos 90 dias" },
];

function inicioPeriodo(p: string): string {
  const hoje = new Date();
  if (p === "mes") return iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  const d = new Date(hoje);
  d.setDate(d.getDate() - Number(p) + 1);
  return iso(d);
}

function Historico() {
  const [periodo, setPeriodo] = useState("mes");
  const vendas = useVendas(inicioPeriodo(periodo), true);
  const cancelar = useCancelarVenda();
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  const lista = vendas.data ?? [];
  const validas = lista.filter((v) => !v.cancelada);
  const total = validas.reduce((s, v) => s + v.total, 0);
  const porForma = FORMAS_PAGAMENTO.map((f) => ({
    ...f,
    valor: validas.filter((v) => v.forma_pagamento === f.valor).reduce((s, v) => s + v.total, 0),
  })).filter((f) => f.valor > 0);
  const maisVendidos = [
    ...validas
      .flatMap((v) => v.itens)
      .reduce(
        (m, i) => m.set(i.produto_nome, (m.get(i.produto_nome) ?? 0) + i.quantidade),
        new Map<string, number>(),
      )
      .entries(),
  ]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SelectCampo
          className="w-48"
          opcoes={PERIODOS}
          valor={periodo}
          onValueChange={setPeriodo}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] border border-jt-line bg-jt-panel p-4">
          <p className="text-xs text-jt-muted">Total vendido</p>
          <p className="num mt-1 font-display text-2xl font-bold text-jt-text">{reais(total)}</p>
          <p className="mt-0.5 text-xs text-jt-muted">
            {validas.length} {validas.length === 1 ? "venda" : "vendas"}
          </p>
        </div>
        <div className="rounded-[20px] border border-jt-line bg-jt-panel p-4">
          <p className="text-xs text-jt-muted">Por forma de pagamento</p>
          {porForma.length === 0 ? (
            <p className="mt-2 text-sm text-jt-muted">—</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {porForma.map((f) => (
                <li key={f.valor} className="flex justify-between">
                  <span className="text-jt-muted">{f.rotulo}</span>
                  <span className="num font-medium text-jt-text">{reais(f.valor)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-[20px] border border-jt-line bg-jt-panel p-4">
          <p className="text-xs text-jt-muted">Mais vendidos</p>
          {maisVendidos.length === 0 ? (
            <p className="mt-2 text-sm text-jt-muted">—</p>
          ) : (
            <ol className="mt-2 space-y-1 text-sm">
              {maisVendidos.map(([nome, qtd]) => (
                <li key={nome} className="flex justify-between gap-2">
                  <span className="truncate text-jt-text">{nome}</span>
                  <span className="num shrink-0 text-jt-muted">{qtd} un.</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {erro ? <p className="text-sm text-jt-coral">{erro}</p> : null}

      {vendas.isLoading ? (
        <Carregando />
      ) : lista.length === 0 ? (
        <VazioBloco>Nenhuma venda neste período.</VazioBloco>
      ) : (
        <div className="overflow-x-auto rounded-[20px] border border-jt-line bg-jt-panel">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-jt-panel-2/60">
              <tr className="text-left text-xs text-jt-muted">
                <th className="px-4 py-3 font-medium">Quando</th>
                <th className="px-3 py-3 font-medium">Itens</th>
                <th className="px-3 py-3 font-medium">Comprador</th>
                <th className="px-3 py-3 font-medium">Pagamento</th>
                <th className="px-3 py-3 text-right font-medium">Total</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-jt-line">
              {lista.map((v) => (
                <tr key={v.id} className={cn(v.cancelada && "opacity-50")}>
                  <td className="num px-4 py-3 text-jt-muted">
                    {dataHoraBR(v.created_at)}
                    <span className="block text-[11px]">
                      {v.origem === "reserva" ? "Reserva" : "Balcão"}
                      {v.vendido_por_nome ? ` · ${v.vendido_por_nome}` : ""}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-jt-text">
                    {v.itens
                      .map((i) => `${i.quantidade}× ${i.produto_nome} (${i.variacao_nome})`)
                      .join(", ")}
                  </td>
                  <td className="px-3 py-3 text-jt-muted">{v.comprador_nome ?? "—"}</td>
                  <td className="px-3 py-3 text-jt-muted">{rotuloForma(v.forma_pagamento)}</td>
                  <td
                    className={cn(
                      "num px-3 py-3 text-right font-medium text-jt-text",
                      v.cancelada && "line-through",
                    )}
                  >
                    {reais(v.total)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    {v.cancelada ? (
                      <span className="text-xs text-jt-muted">Cancelada</span>
                    ) : confirmando === v.id ? (
                      <span className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          className="text-xs font-medium text-jt-coral hover:underline"
                          onClick={() => {
                            setErro("");
                            cancelar.mutate(v.id, {
                              onSuccess: () => {
                                setConfirmando(null);
                                void registrarAuditoria({
                                  acao: "cancelou",
                                  entidade: "loja_vendas",
                                  entidadeId: v.id,
                                  detalhe: reais(v.total),
                                });
                              },
                              onError: (e) => setErro(mensagemErro(e)),
                            });
                          }}
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          className="text-xs text-jt-muted hover:underline"
                          onClick={() => setConfirmando(null)}
                        >
                          Voltar
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="text-xs text-jt-muted hover:text-jt-coral hover:underline"
                        onClick={() => setConfirmando(v.id)}
                        title="Cancela a venda e devolve os itens ao estoque"
                      >
                        Cancelar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
