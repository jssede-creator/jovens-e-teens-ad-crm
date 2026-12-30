import { createFileRoute } from "@tanstack/react-router";
import { addDays, addMonths, format, parseISO, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";

import {
  CartaoCompromisso,
  CompromissoDialog,
  diasDaSemana,
  GradeHoras,
  GradeMes,
  MiniCalendario,
} from "@/components/crm/agenda-visoes";
import { PageHeader } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import {
  ORDEM_TIPOS,
  TIPOS_AGENDA,
  tiposPermitidos,
  useAgenda,
  type Compromisso,
  type TipoAgenda,
} from "@/lib/agenda";
import { hojeISO, iso } from "@/lib/ebd";
import { mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/calendario")({
  head: () => ({
    meta: [
      { title: "Calendário — AD CRM | Jovens e Teens AD" },
      {
        name: "description",
        content: "Escalas, eventos, aulas, atividades fixas e papos retos por dia, semana ou mês.",
      },
      { property: "og:title", content: "Calendário — AD CRM" },
      {
        property: "og:description",
        content: "Escalas, eventos, aulas, atividades fixas e papos retos em um só lugar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Calendario,
});

type Visao = "dia" | "semana" | "mes";

const VISOES: { chave: Visao; rotulo: string }[] = [
  { chave: "dia", rotulo: "Dia" },
  { chave: "semana", rotulo: "Semana" },
  { chave: "mes", rotulo: "Mês" },
];

function visaoInicial(): Visao {
  if (typeof window === "undefined") return "semana";
  return window.matchMedia("(min-width: 768px)").matches ? "semana" : "dia";
}

function tituloPeriodo(visao: Visao, ref: Date): string {
  if (visao === "dia") return format(ref, "EEEE, d 'de' MMMM", { locale: ptBR });
  if (visao === "mes") return format(ref, "MMMM 'de' yyyy", { locale: ptBR });
  const dias = diasDaSemana(ref);
  const ini = dias[0]!;
  const fim = dias[6]!;
  const mesmoMes = ini.getMonth() === fim.getMonth();
  return mesmoMes
    ? `${format(ini, "d")} a ${format(fim, "d 'de' MMMM yyyy", { locale: ptBR })}`
    : `${format(ini, "d MMM", { locale: ptBR })} a ${format(fim, "d MMM yyyy", { locale: ptBR })}`;
}

function Calendario() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "calendario" }, acesso);
  const permitidos = tiposPermitidos(acesso);
  const consulta = useAgenda(acesso, pode);

  const [visao, setVisao] = useState<Visao>(visaoInicial);
  const [selecionado, setSelecionado] = useState(hojeISO());
  const [mesMini, setMesMini] = useState(() => startOfMonth(new Date()));
  const [ocultos, setOcultos] = useState<Set<TipoAgenda>>(new Set());
  const [aberto, setAberto] = useState<Compromisso | null>(null);

  const todos = useMemo(() => consulta.data ?? [], [consulta.data]);
  const visiveis = useMemo(() => todos.filter((c) => !ocultos.has(c.tipo)), [todos, ocultos]);
  const referencia = parseISO(selecionado);

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Calendário" />
        <Carregando />
      </>
    );
  }
  if (!pode) {
    return (
      <>
        <PageHeader titulo="Calendário" />
        <SemPermissao mensagem="Sua conta não tem acesso ao calendário do ministério." />
      </>
    );
  }

  const tiposDisponiveis = ORDEM_TIPOS.filter((t) =>
    t === "escala"
      ? todos.some((c) => c.tipo === "escala")
      : t === "evento"
        ? permitidos.eventos
        : t === "aula"
          ? permitidos.ebd
          : t === "atividade"
            ? permitidos.atividades
            : permitidos.papo,
  );

  const escolherDia = (chave: string) => {
    setSelecionado(chave);
    setMesMini(startOfMonth(parseISO(chave)));
  };
  const mover = (passo: 1 | -1) => {
    const novo =
      visao === "dia"
        ? addDays(referencia, passo)
        : visao === "semana"
          ? addDays(referencia, 7 * passo)
          : addMonths(referencia, passo);
    escolherDia(iso(novo));
  };
  const alternarTipo = (t: TipoAgenda) => {
    setOcultos((atual) => {
      const novo = new Set(atual);
      if (novo.has(t)) novo.delete(t);
      else novo.add(t);
      return novo;
    });
  };

  const doDia = visiveis.filter((c) => c.data === selecionado);
  const contagem = (t: TipoAgenda) => todos.filter((c) => c.tipo === t).length;

  return (
    <>
      <PageHeader
        titulo="Calendário"
        descricao="Suas escalas, eventos, aulas da EBD, atividades fixas e papos retos. Toque num compromisso para ver os detalhes."
      />

      {/* Barra de período e visão */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => mover(-1)}
            className="grid h-9 w-9 place-items-center rounded-full border border-jt-line bg-jt-panel text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
            aria-label="Período anterior"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => mover(1)}
            className="grid h-9 w-9 place-items-center rounded-full border border-jt-line bg-jt-panel text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
            aria-label="Próximo período"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <h2 className="font-display text-lg font-semibold text-jt-text first-letter:uppercase sm:text-xl">
          {tituloPeriodo(visao, referencia)}
        </h2>
        <button
          type="button"
          onClick={() => escolherDia(hojeISO())}
          className="h-9 rounded-full border border-jt-line bg-jt-panel px-3.5 text-sm font-medium text-jt-text hover:bg-jt-panel-2"
        >
          Hoje
        </button>

        <div
          role="tablist"
          aria-label="Visão do calendário"
          className="ml-auto inline-flex rounded-full border border-jt-line bg-jt-panel-2 p-1"
        >
          {VISOES.map((v) => (
            <button
              key={v.chave}
              type="button"
              role="tab"
              aria-selected={visao === v.chave}
              onClick={() => setVisao(v.chave)}
              className={cn(
                "h-8 rounded-full px-3.5 text-sm transition",
                visao === v.chave
                  ? "bg-jt-panel font-medium text-jt-text shadow-sm"
                  : "text-jt-muted hover:text-jt-text",
              )}
            >
              {v.rotulo}
            </button>
          ))}
        </div>
      </div>

      {/* Filtros por tipo */}
      {tiposDisponiveis.length > 1 ? (
        <div className="mb-4 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setOcultos(new Set())}
            aria-pressed={ocultos.size === 0}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition",
              ocultos.size === 0
                ? "border-jt-blue bg-jt-blue text-white dark:border-white dark:bg-white dark:text-slate-900"
                : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
            )}
          >
            {ocultos.size === 0 ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
            Tudo
          </button>
          {tiposDisponiveis.map((t) => {
            const ativo = !ocultos.has(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => alternarTipo(t)}
                aria-pressed={ativo}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition",
                  ativo
                    ? "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2"
                    : "border-dashed border-jt-line bg-transparent text-jt-muted line-through decoration-jt-muted/60",
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    TIPOS_AGENDA[t].ponto,
                    !ativo && "opacity-40",
                  )}
                  aria-hidden
                />
                {TIPOS_AGENDA[t].plural}
                <span className="num text-jt-muted">{contagem(t)}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {consulta.error ? (
        <p className="mb-3 text-sm text-jt-coral">{mensagemErro(consulta.error)}</p>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="overflow-hidden rounded-[20px] border border-jt-line bg-jt-panel shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {consulta.isLoading ? (
            <p className="px-6 py-16 text-center text-sm text-jt-muted">Carregando a agenda…</p>
          ) : visao === "mes" ? (
            <GradeMes
              mes={startOfMonth(referencia)}
              compromissos={visiveis}
              selecionado={selecionado}
              onSelecionar={(d) => {
                escolherDia(d);
                setVisao("dia");
              }}
              onAbrir={setAberto}
            />
          ) : (
            <GradeHoras
              dias={visao === "dia" ? [referencia] : diasDaSemana(referencia)}
              compromissos={visiveis}
              selecionado={selecionado}
              onSelecionar={(d) => {
                escolherDia(d);
                if (visao === "semana") setVisao("dia");
              }}
              onAbrir={setAberto}
            />
          )}
        </section>

        <aside className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <div className="rounded-[20px] border border-jt-line bg-jt-panel p-4">
            <MiniCalendario
              mes={mesMini}
              onMes={setMesMini}
              selecionado={selecionado}
              onSelecionar={escolherDia}
              compromissos={visiveis}
            />
          </div>

          <div className="rounded-[20px] border border-jt-line bg-jt-panel p-4">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-jt-text first-letter:uppercase">
                {selecionado === hojeISO()
                  ? "Hoje"
                  : format(referencia, "EEEE, d 'de' MMM", { locale: ptBR })}
              </h3>
              <span className="text-xs text-jt-muted">
                {doDia.length === 0
                  ? "nada marcado"
                  : `${doDia.length} ${doDia.length === 1 ? "compromisso" : "compromissos"}`}
              </span>
            </div>
            {doDia.length === 0 ? (
              <p className="rounded-xl bg-jt-panel-2/60 px-4 py-6 text-center text-xs text-jt-muted">
                Dia livre. Escolha outro dia no calendário acima.
              </p>
            ) : (
              <ul className="space-y-2">
                {doDia.map((c) => (
                  <li key={c.id}>
                    <CartaoCompromisso c={c} onAbrir={setAberto} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      <CompromissoDialog compromisso={aberto} onFechar={() => setAberto(null)} />
    </>
  );
}
