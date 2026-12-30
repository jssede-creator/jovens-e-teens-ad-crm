import { createFileRoute } from "@tanstack/react-router";
import { HandHeart, Lock } from "lucide-react";
import { useState } from "react";

import { PageHeader, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import {
  AVISO_MIGRACAO_ORACAO,
  CATEGORIAS_ORACAO,
  haQuanto,
  STATUS_PEDIDO,
  useOrar,
  usePedidosVisiveis,
  type PedidoVisivel,
} from "@/lib/oracao";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/oracao/interceder")({
  head: () => ({
    meta: [
      { title: "Interceder — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Pedidos de oração enviados à equipe de intercessão." },
      { property: "og:title", content: "Interceder — AD CRM" },
      { property: "og:description", content: "Pedidos de oração da equipe de intercessão." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Interceder,
});

type Aba = "abertos" | "respondidos";
type FiltroSigilo = "todos" | "lideranca" | "intercessao";

function Interceder() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const intercessao = podeVer({ tipo: "modulo", modulo: "oracao_intercessao" }, acesso);
  const pastoral = podeVer({ tipo: "modulo", modulo: "anotacoes_pastorais" }, acesso);
  const pode = intercessao || pastoral;
  const consulta = usePedidosVisiveis(pode);
  const [aba, setAba] = useState<Aba>("abertos");
  const [categoria, setCategoria] = useState("");
  const [sigilo, setSigilo] = useState<FiltroSigilo>("todos");

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Interceder" />
        <Carregando />
      </>
    );
  }
  if (!pode) {
    return (
      <>
        <PageHeader titulo="Interceder" />
        <SemPermissao mensagem="Esta tela é da equipe de intercessão. Peça a permissão “Equipe de intercessão” à liderança." />
      </>
    );
  }
  if (consulta.data === null) {
    return (
      <>
        <PageHeader titulo="Interceder" />
        <VazioBloco>{AVISO_MIGRACAO_ORACAO}</VazioBloco>
      </>
    );
  }

  const todos = consulta.data ?? [];
  const lista = todos.filter(
    (p) =>
      (aba === "abertos" ? p.status === "aberto" : p.status === "respondido") &&
      (!categoria || p.categoria === categoria) &&
      (sigilo === "todos" || p.visibilidade === sigilo),
  );
  const abertos = todos.filter((p) => p.status === "aberto").length;
  const respondidos = todos.filter((p) => p.status === "respondido").length;

  return (
    <>
      <PageHeader
        titulo="Interceder"
        descricao={
          pastoral
            ? "Todos os pedidos dos últimos 4 meses, inclusive os sigilosos (só para a liderança). Toque em “Estou orando” para a pessoa saber que não está sozinha."
            : "Pedidos enviados à equipe de intercessão nos últimos 4 meses. Toque em “Estou orando” para a pessoa saber que não está sozinha."
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3 border-b border-jt-line">
        {(
          [
            ["abertos", "Em oração", abertos],
            ["respondidos", "Respondidos", respondidos],
          ] as const
        ).map(([chave, rotulo, n]) => (
          <button
            key={chave}
            type="button"
            onClick={() => setAba(chave)}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-1 pb-2.5 text-sm transition",
              aba === chave
                ? "border-jt-blue font-medium text-jt-text"
                : "border-transparent text-jt-muted hover:text-jt-text",
            )}
          >
            {rotulo}
            <span className="num text-xs opacity-70">{n}</span>
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {["", ...CATEGORIAS_ORACAO].map((c) => (
          <button
            key={c || "todas"}
            type="button"
            aria-pressed={categoria === c}
            onClick={() => setCategoria(c)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs transition",
              categoria === c
                ? "border-jt-blue bg-jt-blue text-white"
                : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
            )}
          >
            {c || "Todos os assuntos"}
          </button>
        ))}
        {pastoral ? (
          <select
            value={sigilo}
            onChange={(e) => setSigilo(e.target.value as FiltroSigilo)}
            aria-label="Filtrar por quem vê o pedido"
            className="ml-auto h-8 rounded-full border border-jt-line bg-jt-panel px-3 text-xs text-jt-text"
          >
            <option value="todos">Sigilosos e da intercessão</option>
            <option value="lideranca">Só os sigilosos</option>
            <option value="intercessao">Só os da intercessão</option>
          </select>
        ) : null}
      </div>

      {consulta.isLoading ? (
        <Carregando />
      ) : consulta.error ? (
        <p className="text-sm text-jt-coral">{mensagemErro(consulta.error)}</p>
      ) : lista.length === 0 ? (
        <VazioBloco>
          {aba === "abertos"
            ? "Nenhum pedido em oração agora."
            : "Nenhum pedido respondido ainda. Quando alguém marcar que Deus respondeu, aparece aqui."}
        </VazioBloco>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((p) => (
            <PedidoCartao key={p.id} pedido={p} />
          ))}
        </ul>
      )}
    </>
  );
}

function PedidoCartao({ pedido }: { pedido: PedidoVisivel }) {
  const orar = useOrar();
  const [erro, setErro] = useState("");
  const sigiloso = pedido.visibilidade === "lideranca";

  return (
    <li
      className={cn(
        "flex flex-col rounded-[20px] border bg-jt-panel p-4",
        sigiloso ? "border-jt-gold/60" : "border-jt-line",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-jt-text">{pedido.categoria}</span>
        <span className="text-xs text-jt-muted">· {haQuanto(pedido.created_at)}</span>
        {sigiloso ? (
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-jt-gold/15 px-2 py-0.5 text-[11px] font-medium text-jt-gold">
            <Lock className="h-3 w-3" aria-hidden /> Sigiloso
          </span>
        ) : pedido.status !== "aberto" ? (
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium",
              STATUS_PEDIDO[pedido.status].classe,
            )}
          >
            {STATUS_PEDIDO[pedido.status].rotulo}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-sm font-semibold text-jt-text">
        {pedido.autor_nome ?? "Pedido anônimo"}
        {pedido.anonimo && pedido.autor_nome ? (
          <span className="ml-1.5 text-xs font-normal text-jt-muted">(anônimo para a equipe)</span>
        ) : null}
      </p>
      <p className="mt-2 flex-1 whitespace-pre-line text-sm text-jt-text">{pedido.texto}</p>
      {pedido.testemunho ? (
        <p className="mt-2 rounded-lg bg-jt-success/10 px-2.5 py-1.5 text-xs text-jt-text">
          Testemunho: {pedido.testemunho}
        </p>
      ) : null}

      <div className="mt-3 flex items-center gap-3">
        {pedido.status === "aberto" ? (
          <button
            type="button"
            aria-pressed={pedido.eu_orando}
            disabled={orar.isPending}
            onClick={() =>
              orar.mutate(
                { id: pedido.id, orando: !pedido.eu_orando },
                { onError: (e) => setErro(mensagemErro(e)), onSuccess: () => setErro("") },
              )
            }
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition",
              pedido.eu_orando
                ? "bg-jt-gold/15 text-jt-gold"
                : "border border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
            )}
          >
            <HandHeart className="h-4 w-4" aria-hidden />
            {pedido.eu_orando ? "Você está orando" : "Estou orando"}
          </button>
        ) : null}
        <span className="num text-xs text-jt-muted">
          {pedido.orando === 0 ? "ninguém orando ainda" : `${pedido.orando} orando`}
        </span>
      </div>
      {erro ? <p className="mt-1 text-xs text-jt-coral">{erro}</p> : null}
    </li>
  );
}
