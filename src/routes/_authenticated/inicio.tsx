import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { differenceInCalendarDays, format, parseISO, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowRight,
  Cake,
  CalendarCheck,
  ChevronRight,
  ClipboardCheck,
  HandHeart,
  MessageCircle,
  ShoppingBag,
  Ticket,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { CompromissoDialog, MiniCalendario } from "@/components/crm/agenda-visoes";
import { AprovacoesEventos } from "@/components/crm/aprovacoes-eventos";
import { InstalarAppAviso } from "@/components/crm/instalar-app";
import { useAcesso } from "@/hooks/use-acesso";
import { useSituacaoCadastro } from "@/hooks/use-situacao-cadastro";
import { supabase } from "@/integrations/supabase/client";
import { horaCurta, TIPOS_AGENDA, useAgenda, type Compromisso } from "@/lib/agenda";
import { linkWhatsApp } from "@/lib/analytics";
import { DIAS_ANIVERSARIANTES, quandoAniversario, useAniversariantes } from "@/lib/aniversariantes";
import { useMinhasEscalas } from "@/lib/escalas";
import { hojeISO, iniciais } from "@/lib/ebd";
import { carregarEventos } from "@/lib/eventos";
import { itensVisiveis, navegacao, podeVer } from "@/lib/nav";
import { pedidosParaOrar, usePedidosVisiveis } from "@/lib/oracao";
import { cn } from "@/lib/utils";
import { useReservas } from "@/lib/lojinha";
import { pendenciaVisitante, useVisitantes } from "@/lib/visitantes";

export const Route = createFileRoute("/_authenticated/inicio")({
  head: () => ({
    meta: [
      { title: "Menu inicial — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Seu dia no ministério: agenda, pendências e atalhos." },
      { property: "og:title", content: "Menu inicial — AD CRM" },
      { property: "og:description", content: "Seu dia no ministério: agenda e pendências." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MenuInicial,
});

function saudacao(h = new Date().getHours()) {
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/** Barra fina de progresso, 0 a 1. */
function Barra({ valor, cor }: { valor: number; cor: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, valor)) * 100);
  return (
    <div className="flex gap-1" aria-hidden>
      <div className="h-1.5 overflow-hidden rounded-full" style={{ width: `${pct}%` }}>
        <div className={cn("h-full w-full rounded-full", cor)} />
      </div>
      <div className="h-1.5 flex-1 rounded-full bg-jt-panel-2" />
    </div>
  );
}

/** Cartão de situação: título com ícone, ação à direita e uma linha com barra. */
function CartaoSituacao({
  icone: Icone,
  corIcone,
  titulo,
  acao,
  rotulo,
  valor,
  progresso,
  corBarra,
}: {
  icone: LucideIcon;
  corIcone: string;
  titulo: string;
  acao?: { texto: string; to: "/perfil/escalas" | "/perfil" | "/" | "/calendario" };
  rotulo: string;
  valor: string;
  progresso: number | null;
  corBarra: string;
}) {
  return (
    <div className="flex flex-col rounded-[20px] border border-jt-line bg-jt-panel p-4">
      <div className="flex items-center gap-2">
        <span className={cn("grid h-6 w-6 place-items-center rounded-md", corIcone)}>
          <Icone className="h-3.5 w-3.5" aria-hidden />
        </span>
        <p className="text-sm font-medium text-jt-text">{titulo}</p>
        {acao ? (
          <Link to={acao.to} className="ml-auto text-xs text-jt-muted hover:text-jt-text">
            {acao.texto}
          </Link>
        ) : null}
      </div>
      <div className="mt-auto pt-6">
        <div className="mb-2 flex items-baseline justify-between gap-2 text-sm">
          <span className="truncate text-jt-muted">{rotulo}</span>
          <span className="num shrink-0 font-semibold text-jt-text">{valor}</span>
        </div>
        {progresso != null ? <Barra valor={progresso} cor={corBarra} /> : <div className="h-1.5" />}
      </div>
    </div>
  );
}

type Atalho = {
  chave: string;
  numero: number;
  rotulo: string;
  icone: LucideIcon;
  fundo: string;
  corIcone: string;
  to:
    | "/perfil/escalas"
    | "/eventos/painel"
    | "/oracao/interceder"
    | "/visitantes"
    | "/papo-reto/aprovacoes"
    | "/lojinha/vendas"
    | "/inicio";
  hash?: string;
};

function AtalhoNumero({ a }: { a: Atalho }) {
  const Icone = a.icone;
  return (
    <Link
      to={a.to}
      {...(a.hash ? { hash: a.hash } : {})}
      className={cn(
        "group flex items-center gap-3 rounded-[18px] p-3.5 transition hover:brightness-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold",
        a.fundo,
      )}
    >
      <span
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/80 dark:bg-black/20",
          a.corIcone,
        )}
      >
        <Icone className="h-4.5 w-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="num block font-display text-xl font-bold leading-none text-jt-text">
          {a.numero}
        </span>
        <span className="mt-1 block truncate text-xs text-jt-muted">{a.rotulo}</span>
      </span>
      <ChevronRight
        className="h-4 w-4 shrink-0 text-jt-muted transition group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}

/** Cartão de contagem regressiva de um compromisso. */
function CartaoContagem({ c, onAbrir }: { c: Compromisso; onAbrir: (c: Compromisso) => void }) {
  const dias = differenceInCalendarDays(parseISO(c.data), new Date());
  const t = TIPOS_AGENDA[c.tipo];
  return (
    <button
      type="button"
      onClick={() => onAbrir(c)}
      className="flex flex-col rounded-[18px] border border-jt-line bg-jt-panel p-4 text-left transition hover:bg-jt-panel-2/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold"
    >
      <div className="flex items-start gap-2">
        <span className={cn("mt-1 h-2.5 w-2.5 shrink-0 rounded-full", t.ponto)} aria-hidden />
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-jt-text">{c.titulo}</p>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium", t.bloco)}>
          {t.rotulo}
        </span>
      </div>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="num font-display text-3xl font-bold leading-none text-jt-text">
          {format(parseISO(c.data), "d")}
        </span>
        <span className="text-sm capitalize text-jt-muted">
          {format(parseISO(c.data), "MMMM", { locale: ptBR })}
        </span>
        <span className="num ml-auto text-xs text-jt-muted">{horaCurta(c.inicio)}</span>
      </p>
      <div className="mt-3 flex items-baseline justify-between text-xs text-jt-muted">
        <span>{c.detalhe || " "}</span>
        <span className="num shrink-0 font-medium text-jt-text">
          {dias <= 0 ? "Hoje" : dias === 1 ? "Amanhã" : `em ${dias} dias`}
        </span>
      </div>
      <div className="mt-2">
        <Barra valor={1 - Math.min(dias, 30) / 30} cor={t.ponto} />
      </div>
    </button>
  );
}

function MenuInicial() {
  const { data: acesso } = useAcesso();
  const [nome, setNome] = useState("");
  const [contaId, setContaId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      setNome(((user?.user_metadata?.["nome"] as string | undefined) ?? "").split(" ")[0] ?? "");
      setContaId(user?.id ?? null);
    });
  }, []);

  const hoje = hojeISO();
  const veCalendario = podeVer({ tipo: "modulo", modulo: "calendario" }, acesso);
  const vePapo = podeVer({ tipo: "modulo", modulo: "papo_reto" }, acesso);
  const respondePapo = podeVer({ tipo: "modulo", modulo: "papo_reto_gerenciar" }, acesso);
  const veEventos = podeVer({ tipo: "modulo", modulo: "eventos" }, acesso);
  const geraEventos = podeVer({ tipo: "modulo", modulo: "eventos_gerenciar" }, acesso);
  const veVisitantes = podeVer({ tipo: "modulo", modulo: "visitantes" }, acesso);
  const veOracao =
    podeVer({ tipo: "modulo", modulo: "oracao_intercessao" }, acesso) ||
    podeVer({ tipo: "modulo", modulo: "anotacoes_pastorais" }, acesso);

  const agenda = useAgenda(acesso, Boolean(acesso));
  const minhasEscalas = useMinhasEscalas(Boolean(acesso));
  const aniversarios = useAniversariantes(Boolean(acesso));
  const oracao = usePedidosVisiveis(veOracao);
  const visitantes = useVisitantes(veVisitantes);
  const veLojinha = podeVer({ tipo: "modulo", modulo: "lojinha_gerenciar" }, acesso);
  const reservasLoja = useReservas(true, veLojinha);
  const cadastro = useSituacaoCadastro();
  const eventosAprovacao = useQuery({
    queryKey: ["eventos", contaId],
    enabled: geraEventos && contaId !== null,
    queryFn: () => carregarEventos(contaId),
  });
  const papoPendentes = useQuery({
    queryKey: ["inicio", "papo-pendentes"],
    enabled: respondePapo,
    queryFn: async () => {
      const { count } = await supabase
        .from("papo_reto_agendamentos")
        .select("id", { count: "exact", head: true })
        .eq("status", "pendente")
        .gte("data", hojeISO());
      return count ?? 0;
    },
  });

  const [mes, setMes] = useState(() => startOfMonth(new Date()));
  const [diaEscolhido, setDiaEscolhido] = useState<string | null>(null);
  const [aberto, setAberto] = useState<Compromisso | null>(null);

  const compromissos = useMemo(() => agenda.data ?? [], [agenda.data]);
  const futuros = compromissos.filter((c) => c.data >= hoje && c.tipo !== "horario");
  // Destaques: o que é pessoal ou especial primeiro; atividades semanais completam.
  const destaques = [
    ...futuros.filter((c) => c.tipo !== "atividade").slice(0, 4),
    ...futuros.filter((c) => c.tipo === "atividade"),
  ]
    .slice(0, 4)
    .sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio));
  const listaDia = diaEscolhido
    ? compromissos.filter((c) => c.data === diaEscolhido && c.tipo !== "horario")
    : destaques;

  // Situação
  const escalasFuturas = (minhasEscalas.data ?? []).filter((e) => e.data >= hoje);
  const escalasConfirmadas = escalasFuturas.filter((e) => e.status === "confirmado").length;
  const escalasPendentes = escalasFuturas.filter((e) => e.status === "pendente").length;
  const proximo = futuros[0] ?? null;
  const situacao = cadastro.data?.situacao;
  const etapas = situacao === "completo" ? 2 : situacao === "basico" ? 1 : 0;
  const cadastroIncompleto = situacao !== undefined && situacao !== "completo";

  // Pendências numeradas
  const aniversariantes = aniversarios.data ?? [];
  const atalhos: Atalho[] = [];
  if (escalasFuturas.length > 0) {
    atalhos.push({
      chave: "escalas",
      numero: escalasPendentes,
      rotulo: escalasPendentes === 1 ? "Escala para confirmar" : "Escalas para confirmar",
      icone: CalendarCheck,
      fundo: "bg-violet-50 dark:bg-violet-500/10",
      corIcone: "text-violet-600 dark:text-violet-300",
      to: "/perfil/escalas",
    });
  }
  if (veEventos) {
    const proximos30 = futuros.filter(
      (c) => c.tipo === "evento" && differenceInCalendarDays(parseISO(c.data), new Date()) <= 30,
    ).length;
    atalhos.push({
      chave: "eventos",
      numero: proximos30,
      rotulo: "Eventos nos próximos 30 dias",
      icone: Ticket,
      fundo: "bg-amber-50 dark:bg-amber-500/10",
      corIcone: "text-amber-600 dark:text-amber-300",
      to: "/eventos/painel",
    });
  }
  if (veVisitantes && visitantes.data) {
    atalhos.push({
      chave: "visitantes",
      numero: visitantes.data.filter((v) => pendenciaVisitante(v) != null).length,
      rotulo: "Visitantes esperando contato",
      icone: UserPlus,
      fundo: "bg-sky-50 dark:bg-sky-500/10",
      corIcone: "text-sky-600 dark:text-sky-300",
      to: "/visitantes",
    });
  }
  if (veOracao && oracao.data) {
    atalhos.push({
      chave: "oracao",
      numero: pedidosParaOrar(oracao.data).length,
      rotulo: "Pedidos de oração novos",
      icone: HandHeart,
      fundo: "bg-emerald-50 dark:bg-emerald-500/10",
      corIcone: "text-emerald-600 dark:text-emerald-300",
      to: "/oracao/interceder",
    });
  }
  if (respondePapo && papoPendentes.data != null) {
    atalhos.push({
      chave: "papo",
      numero: papoPendentes.data,
      rotulo: "Papos retos para responder",
      icone: MessageCircle,
      fundo: "bg-indigo-50 dark:bg-indigo-500/10",
      corIcone: "text-indigo-600 dark:text-indigo-300",
      to: "/papo-reto/aprovacoes",
    });
  }
  if (veLojinha && reservasLoja.data) {
    atalhos.push({
      chave: "lojinha",
      numero: reservasLoja.data.filter((r) => r.status === "pendente").length,
      rotulo: "Reservas novas na Lojinha",
      icone: ShoppingBag,
      fundo: "bg-orange-50 dark:bg-orange-500/10",
      corIcone: "text-orange-600 dark:text-orange-300",
      to: "/lojinha/vendas",
    });
  }
  if (aniversariantes.length > 0) {
    atalhos.push({
      chave: "aniversarios",
      numero: aniversariantes.length,
      rotulo: `Aniversários em ${DIAS_ANIVERSARIANTES} dias`,
      icone: Cake,
      fundo: "bg-rose-50 dark:bg-rose-500/10",
      corIcone: "text-rose-600 dark:text-rose-300",
      to: "/inicio",
      hash: "aniversariantes",
    });
  }

  const areas = navegacao.flatMap((grupo) =>
    itensVisiveis(grupo.itens, acesso).filter((i) => i.rota !== "/inicio" && i.rota !== "/"),
  );
  const dataHoje = format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-jt-text sm:text-[28px]">
          {saudacao()}
          {nome ? `, ${nome}` : ""}
        </h1>
        <p className="mt-1 text-sm text-jt-muted first-letter:uppercase">
          {dataHoje}. Aqui está o seu dia no ministério.
        </p>
      </header>

      {cadastroIncompleto ? (
        <Link
          to="/"
          className="flex flex-wrap items-center gap-4 rounded-[20px] border border-jt-gold/40 bg-jt-gold/5 p-4 transition hover:bg-jt-gold/10"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-jt-gold/15 text-jt-gold">
            <ClipboardCheck className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-jt-text">
              {etapas === 0 ? "Faça seu cadastro no ministério" : "Complete seu cadastro"}
            </span>
            <span className="block text-xs text-jt-muted">
              {etapas === 0
                ? "Leva poucos minutos e libera tudo o que é seu no CRM."
                : "Falta a parte de estudo, trabalho e composição familiar."}
            </span>
          </span>
          <span className="flex items-center gap-1 text-sm font-medium text-jt-gold">
            {etapas} de 2 etapas <ArrowRight className="h-4 w-4" aria-hidden />
          </span>
        </Link>
      ) : null}

      <InstalarAppAviso />

      {/* Situação */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <CartaoSituacao
          icone={CalendarCheck}
          corIcone="bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200"
          titulo="Minhas escalas"
          acao={{ texto: "Ver escalas", to: "/perfil/escalas" }}
          rotulo={escalasFuturas.length === 0 ? "Nenhuma escala marcada" : "Confirmadas"}
          valor={
            escalasFuturas.length === 0 ? "—" : `${escalasConfirmadas} / ${escalasFuturas.length}`
          }
          progresso={escalasFuturas.length === 0 ? 0 : escalasConfirmadas / escalasFuturas.length}
          corBarra="bg-violet-500"
        />
        <CartaoSituacao
          icone={Ticket}
          corIcone="bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200"
          titulo="Próximo compromisso"
          {...(veCalendario ? { acao: { texto: "Calendário", to: "/calendario" as const } } : {})}
          rotulo={proximo ? proximo.titulo : "Agenda livre"}
          valor={
            proximo
              ? proximo.data === hoje
                ? `Hoje, ${horaCurta(proximo.inicio)}`
                : format(parseISO(proximo.data), "d MMM", { locale: ptBR })
              : "—"
          }
          progresso={
            proximo
              ? 1 - Math.min(differenceInCalendarDays(parseISO(proximo.data), new Date()), 14) / 14
              : null
          }
          corBarra={proximo ? TIPOS_AGENDA[proximo.tipo].ponto : "bg-amber-500"}
        />
        <CartaoSituacao
          icone={ClipboardCheck}
          corIcone="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"
          titulo="Meu cadastro"
          acao={
            situacao === "completo"
              ? { texto: "Editar", to: "/perfil" }
              : { texto: "Completar", to: "/" }
          }
          rotulo={cadastro.data?.congregacao ?? "Etapas concluídas"}
          valor={situacao === undefined ? "…" : `${etapas * 50}%`}
          progresso={situacao === undefined ? null : etapas / 2}
          corBarra="bg-emerald-500"
        />
      </div>

      {/* Pendências */}
      {atalhos.length > 0 ? (
        <section>
          <h2 className="mb-3 font-display text-base font-semibold text-jt-text">Pendências</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {atalhos.slice(0, 4).map((a) => (
              <AtalhoNumero key={a.chave} a={a} />
            ))}
          </div>
        </section>
      ) : null}

      {geraEventos && eventosAprovacao.data ? (
        <AprovacoesEventos eventos={eventosAprovacao.data} ocultarVazio />
      ) : null}

      {/* Agenda */}
      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-jt-text">Agenda</h2>
          {veCalendario ? (
            <Link to="/calendario" className="text-xs font-medium text-jt-gold hover:underline">
              Abrir o calendário
            </Link>
          ) : null}
        </div>
        <div className="grid items-start gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="rounded-[20px] border border-jt-line bg-jt-panel p-4">
            <MiniCalendario
              mes={mes}
              onMes={setMes}
              selecionado={diaEscolhido ?? hoje}
              onSelecionar={(d) => setDiaEscolhido(d === diaEscolhido ? null : d)}
              compromissos={compromissos}
            />
          </div>
          <div>
            {diaEscolhido ? (
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <p className="font-medium text-jt-text first-letter:uppercase">
                  {format(parseISO(diaEscolhido), "EEEE, d 'de' MMMM", { locale: ptBR })}
                </p>
                <button
                  type="button"
                  onClick={() => setDiaEscolhido(null)}
                  className="text-xs text-jt-muted hover:text-jt-text"
                >
                  Ver os próximos
                </button>
              </div>
            ) : null}
            {agenda.isLoading ? (
              <p className="rounded-[20px] border border-jt-line bg-jt-panel px-6 py-12 text-center text-sm text-jt-muted">
                Carregando a agenda…
              </p>
            ) : listaDia.length === 0 ? (
              <p className="rounded-[20px] border border-jt-line bg-jt-panel px-6 py-12 text-center text-sm text-jt-muted">
                {diaEscolhido
                  ? "Nada marcado neste dia."
                  : "Nada marcado por enquanto. Escalas, eventos e aulas aparecem aqui."}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {listaDia.slice(0, diaEscolhido ? 8 : 4).map((c) => (
                  <CartaoContagem key={c.id} c={c} onAbrir={setAberto} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Aniversariantes */}
      {aniversariantes.length > 0 ? (
        <section id="aniversariantes" className="scroll-mt-20">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-jt-text">Aniversariantes</h2>
            <span className="text-xs text-jt-muted">próximos {DIAS_ANIVERSARIANTES} dias</span>
          </div>
          <ul className="flex gap-3 overflow-x-auto pb-1">
            {aniversariantes.map((a) => {
              const zap = linkWhatsApp(a.telefone);
              return (
                <li
                  key={a.cadastro_id}
                  className={cn(
                    "flex w-60 shrink-0 items-center gap-3 rounded-[18px] border p-3",
                    a.dias === 0
                      ? "border-rose-300 bg-rose-50 dark:border-rose-400/50 dark:bg-rose-500/10"
                      : "border-jt-line bg-jt-panel",
                  )}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-100 text-xs font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-200">
                    {iniciais(a.nome)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-jt-text">
                      {a.nome}
                    </span>
                    <span className="num block truncate text-xs text-jt-muted">
                      {quandoAniversario(a)} · {a.idade} anos
                    </span>
                  </span>
                  {zap ? (
                    <a
                      href={zap}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Dar parabéns a ${a.nome} pelo WhatsApp`}
                      title="Dar parabéns pelo WhatsApp"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-jt-muted hover:bg-white hover:text-jt-success dark:hover:bg-black/20"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Atalhos */}
      <section>
        <h2 className="mb-3 font-display text-base font-semibold text-jt-text">Atalhos</h2>
        <div className="flex flex-wrap gap-2">
          {areas.map((item) => {
            const Icone = item.icone;
            return (
              <Link
                key={item.rota}
                to={item.rota}
                title={item.descricao}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-jt-line bg-jt-panel px-3.5 text-sm text-jt-text transition hover:bg-jt-panel-2"
              >
                <Icone className="h-4 w-4 text-jt-muted" aria-hidden />
                {item.rotulo}
              </Link>
            );
          })}
        </div>
      </section>

      <CompromissoDialog compromisso={aberto} onFechar={() => setAberto(null)} />
    </div>
  );
}
