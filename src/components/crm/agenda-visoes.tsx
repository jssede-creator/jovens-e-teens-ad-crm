import { Link } from "@tanstack/react-router";
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowRight, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  colunasDoDia,
  horaCurta,
  minutos,
  ORDEM_TIPOS,
  TIPOS_AGENDA,
  type Compromisso,
  type TipoAgenda,
} from "@/lib/agenda";
import { iso } from "@/lib/ebd";
import { cn } from "@/lib/utils";

/** Peças visuais da agenda: grade de horas, mês, minicalendário e detalhe. */

const ALTURA_HORA = 60; // px por hora na grade
const SEMANA_COMECA = 0; // domingo

export function diasDaSemana(referencia: Date): Date[] {
  const inicio = startOfWeek(referencia, { weekStartsOn: SEMANA_COMECA });
  return Array.from({ length: 7 }, (_, i) => addDays(inicio, i));
}

function useAgora(intervaloMs = 60_000) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), intervaloMs);
    return () => clearInterval(id);
  }, [intervaloMs]);
  return agora;
}

/** Selo de situação (confirmado, pendente...). */
function Selo({ texto }: { texto: string }) {
  const positivo = texto === "Confirmado";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-medium",
        positivo
          ? "bg-white/80 text-emerald-700 dark:bg-black/30 dark:text-emerald-300"
          : "bg-white/80 text-amber-700 dark:bg-black/30 dark:text-amber-300",
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 rounded-full", positivo ? "bg-emerald-500" : "bg-amber-500")}
        aria-hidden
      />
      {texto}
    </span>
  );
}

/** Grade de horas para um dia (visão Dia) ou sete (visão Semana). */
export function GradeHoras({
  dias,
  compromissos,
  selecionado,
  onSelecionar,
  onAbrir,
}: {
  dias: Date[];
  compromissos: Compromisso[];
  selecionado: string;
  onSelecionar: (dataIso: string) => void;
  onAbrir: (c: Compromisso) => void;
}) {
  const agora = useAgora();
  const hoje = iso(agora);
  const chaves = dias.map(iso);
  const doPeriodo = compromissos.filter((c) => chaves.includes(c.data));

  // Faixa visível: 7h às 22h, ampliada se algo começar antes ou terminar depois.
  let primeira = 7;
  let ultima = 22;
  for (const c of doPeriodo) {
    primeira = Math.min(primeira, Math.floor(minutos(c.inicio) / 60));
    ultima = Math.max(ultima, Math.ceil(Math.max(minutos(c.fim), minutos(c.inicio) + 30) / 60));
  }
  ultima = Math.min(24, ultima);
  const horas = Array.from({ length: ultima - primeira }, (_, i) => primeira + i);
  const altura = horas.length * ALTURA_HORA;
  const minutoAgora = agora.getHours() * 60 + agora.getMinutes();
  const mostraAgora = minutoAgora >= primeira * 60 && minutoAgora <= ultima * 60;
  const topoAgora = ((minutoAgora - primeira * 60) / 60) * ALTURA_HORA;
  const umDia = dias.length === 1;

  return (
    <div className="overflow-x-auto">
      <div className={cn(umDia ? "min-w-0" : "min-w-[760px]")}>
        {/* Cabeçalho dos dias */}
        <div
          className="grid border-b border-jt-line"
          style={{ gridTemplateColumns: `56px repeat(${dias.length}, minmax(0, 1fr))` }}
        >
          <div />
          {dias.map((d) => {
            const chave = iso(d);
            const ehHoje = chave === hoje;
            const ativo = chave === selecionado;
            return (
              <button
                key={chave}
                type="button"
                onClick={() => onSelecionar(chave)}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 transition hover:bg-jt-panel-2/60",
                  ativo && "bg-jt-panel-2/70",
                )}
              >
                <span className="text-[11px] font-medium uppercase tracking-wide text-jt-muted">
                  {format(d, "EEE", { locale: ptBR }).replace(".", "")}
                </span>
                <span
                  className={cn(
                    "num grid h-8 min-w-8 place-items-center rounded-full px-1.5 text-sm font-semibold",
                    ehHoje
                      ? "bg-jt-blue text-white dark:bg-white dark:text-slate-900"
                      : "text-jt-text",
                  )}
                >
                  {format(d, "d")}
                </span>
              </button>
            );
          })}
        </div>

        {/* Corpo com as horas */}
        <div
          className="relative grid"
          style={{ gridTemplateColumns: `56px repeat(${dias.length}, minmax(0, 1fr))` }}
        >
          <div className="relative" style={{ height: altura }}>
            {horas.map((h, i) => (
              <span
                key={h}
                className="num absolute right-2 -translate-y-1/2 text-[11px] text-jt-muted"
                style={{ top: i * ALTURA_HORA }}
              >
                {i === 0 ? "" : `${String(h).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>

          {dias.map((d) => {
            const chave = iso(d);
            const ehHoje = chave === hoje;
            const doDia = doPeriodo.filter((c) => c.data === chave);
            return (
              <div
                key={chave}
                className={cn(
                  "relative border-l border-jt-line",
                  ehHoje && "bg-jt-gold/[0.03] dark:bg-white/[0.02]",
                )}
                style={{ height: altura }}
              >
                {horas.map((h, i) => (
                  <div
                    key={h}
                    className="absolute inset-x-0 border-t border-jt-line/70"
                    style={{ top: i * ALTURA_HORA }}
                    aria-hidden
                  />
                ))}

                {colunasDoDia(doDia).map(({ item: c, coluna, colunas }) => {
                  const ini = minutos(c.inicio);
                  const fim = Math.max(minutos(c.fim), ini + 30);
                  const topo = ((ini - primeira * 60) / 60) * ALTURA_HORA;
                  const alt = Math.max(((fim - ini) / 60) * ALTURA_HORA - 3, 26);
                  const curto = alt < 48;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onAbrir(c)}
                      title={`${c.titulo} · ${horaCurta(c.inicio)}–${horaCurta(c.fim)}`}
                      className={cn(
                        "absolute overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-left shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition hover:z-10 hover:shadow-md focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold",
                        TIPOS_AGENDA[c.tipo].bloco,
                      )}
                      style={{
                        top: topo + 1,
                        height: alt,
                        left: `calc(${(coluna / colunas) * 100}% + 3px)`,
                        width: `calc(${100 / colunas}% - 6px)`,
                      }}
                    >
                      <p
                        className={cn(
                          "truncate font-medium leading-tight",
                          umDia ? "text-sm" : "text-xs",
                        )}
                      >
                        {c.titulo}
                      </p>
                      {!curto ? (
                        <p className="num truncate text-[11px] leading-tight opacity-75">
                          {horaCurta(c.inicio)} – {horaCurta(c.fim)}
                        </p>
                      ) : null}
                      {!curto && umDia && c.detalhe ? (
                        <p className="truncate text-[11px] leading-tight opacity-75">{c.detalhe}</p>
                      ) : null}
                      {c.selo && alt >= 70 ? (
                        <span className="mt-1 block">
                          <Selo texto={c.selo} />
                        </span>
                      ) : null}
                    </button>
                  );
                })}

                {ehHoje && mostraAgora ? (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                    style={{ top: topoAgora }}
                    aria-hidden
                  >
                    <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-jt-coral" />
                    <span className="h-[2px] flex-1 bg-jt-coral" />
                  </div>
                ) : null}
              </div>
            );
          })}

          {mostraAgora && chaves.includes(hoje) ? (
            <span
              className="num pointer-events-none absolute left-1 z-20 -translate-y-1/2 rounded-full bg-jt-coral px-1.5 py-0.5 text-[10px] font-semibold text-white"
              style={{ top: topoAgora }}
            >
              {format(agora, "HH:mm")}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Visão Mês: grade com até três compromissos por dia e “+N”. */
export function GradeMes({
  mes,
  compromissos,
  selecionado,
  onSelecionar,
  onAbrir,
}: {
  mes: Date;
  compromissos: Compromisso[];
  selecionado: string;
  onSelecionar: (dataIso: string) => void;
  onAbrir: (c: Compromisso) => void;
}) {
  const hoje = iso(new Date());
  const porDia = useMemo(() => {
    const m = new Map<string, Compromisso[]>();
    for (const c of compromissos) m.set(c.data, [...(m.get(c.data) ?? []), c]);
    return m;
  }, [compromissos]);
  const inicio = startOfWeek(startOfMonth(mes), { weekStartsOn: SEMANA_COMECA });
  const fim = endOfWeek(endOfMonth(mes), { weekStartsOn: SEMANA_COMECA });
  const dias: Date[] = [];
  for (let d = inicio; d <= fim; d = addDays(d, 1)) dias.push(d);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px]">
        <div className="grid grid-cols-7 border-b border-jt-line">
          {diasDaSemana(mes).map((d) => (
            <span
              key={d.getDay()}
              className="py-2 text-center text-[11px] font-medium uppercase tracking-wide text-jt-muted"
            >
              {format(d, "EEE", { locale: ptBR }).replace(".", "")}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {dias.map((d) => {
            const chave = iso(d);
            const lista = porDia.get(chave) ?? [];
            const fora = !isSameMonth(d, mes);
            return (
              <div
                key={chave}
                className={cn(
                  "min-h-[112px] border-b border-l border-jt-line p-1.5 first:border-l-0 [&:nth-child(7n+1)]:border-l-0",
                  fora && "bg-jt-panel-2/40",
                  chave === selecionado && "bg-jt-gold/[0.05]",
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelecionar(chave)}
                  className={cn(
                    "num mb-1 grid h-7 min-w-7 place-items-center rounded-full px-1 text-xs font-semibold transition hover:bg-jt-panel-2",
                    chave === hoje
                      ? "bg-jt-blue text-white hover:bg-jt-blue dark:bg-white dark:text-slate-900"
                      : fora
                        ? "text-jt-muted/60"
                        : "text-jt-text",
                  )}
                  aria-label={format(d, "d 'de' MMMM", { locale: ptBR })}
                >
                  {format(d, "d")}
                </button>
                <ul className="space-y-1">
                  {lista.slice(0, 3).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => onAbrir(c)}
                        className={cn(
                          "flex w-full items-center gap-1 truncate rounded-md border-l-2 px-1.5 py-0.5 text-left text-[11px] font-medium",
                          TIPOS_AGENDA[c.tipo].bloco,
                        )}
                      >
                        <span className="num shrink-0 opacity-70">{horaCurta(c.inicio)}</span>
                        <span className="truncate">{c.titulo}</span>
                      </button>
                    </li>
                  ))}
                  {lista.length > 3 ? (
                    <li>
                      <button
                        type="button"
                        onClick={() => onSelecionar(chave)}
                        className="px-1.5 text-[11px] font-medium text-jt-muted hover:text-jt-text"
                      >
                        +{lista.length - 3} mais
                      </button>
                    </li>
                  ) : null}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Minicalendário do mês com pontos coloridos nos dias com compromisso. */
export function MiniCalendario({
  mes,
  onMes,
  selecionado,
  onSelecionar,
  compromissos,
  compacto,
}: {
  mes: Date;
  onMes: (d: Date) => void;
  selecionado: string;
  onSelecionar: (dataIso: string) => void;
  compromissos: Compromisso[];
  /** Sem cabeçalho de navegação (quando a tela já tem um). */
  compacto?: boolean;
}) {
  const hoje = iso(new Date());
  const tiposPorDia = useMemo(() => {
    const m = new Map<string, Set<TipoAgenda>>();
    for (const c of compromissos) {
      const s = m.get(c.data) ?? new Set<TipoAgenda>();
      s.add(c.tipo);
      m.set(c.data, s);
    }
    return m;
  }, [compromissos]);
  const inicio = startOfWeek(startOfMonth(mes), { weekStartsOn: SEMANA_COMECA });
  const dias = Array.from({ length: 42 }, (_, i) => addDays(inicio, i));

  return (
    <div>
      {!compacto ? (
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onMes(startOfMonth(addDays(startOfMonth(mes), -1)))}
            className="grid h-8 w-8 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <p className="font-display text-sm font-semibold capitalize text-jt-text">
            {format(mes, "MMMM yyyy", { locale: ptBR })}
          </p>
          <button
            type="button"
            onClick={() => onMes(startOfMonth(addDays(endOfMonth(mes), 1)))}
            className="grid h-8 w-8 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {diasDaSemana(mes).map((d) => (
          <span key={d.getDay()} className="pb-1 text-[10px] font-medium uppercase text-jt-muted">
            {format(d, "EEEEEE", { locale: ptBR })}
          </span>
        ))}
        {dias.map((d) => {
          const chave = iso(d);
          const tipos = ORDEM_TIPOS.filter((t) => tiposPorDia.get(chave)?.has(t)).slice(0, 3);
          const fora = !isSameMonth(d, mes);
          const ativo = chave === selecionado;
          return (
            <button
              key={chave}
              type="button"
              onClick={() => onSelecionar(chave)}
              className={cn(
                "mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-full text-xs transition",
                ativo
                  ? "bg-jt-blue text-white dark:bg-white dark:text-slate-900"
                  : chave === hoje
                    ? "bg-jt-gold/10 font-semibold text-jt-gold"
                    : fora
                      ? "text-jt-muted/50 hover:bg-jt-panel-2"
                      : "text-jt-text hover:bg-jt-panel-2",
              )}
              aria-label={format(d, "d 'de' MMMM", { locale: ptBR })}
              aria-pressed={ativo}
            >
              <span className="num leading-none">{format(d, "d")}</span>
              <span className="mt-0.5 flex h-1 gap-0.5" aria-hidden>
                {tipos.map((t) => (
                  <span
                    key={t}
                    className={cn(
                      "h-1 w-1 rounded-full",
                      ativo ? "bg-current" : TIPOS_AGENDA[t].ponto,
                    )}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Cartão de compromisso para listas (agenda do dia, tela inicial). */
export function CartaoCompromisso({
  c,
  onAbrir,
  mostrarData,
}: {
  c: Compromisso;
  onAbrir: (c: Compromisso) => void;
  mostrarData?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onAbrir(c)}
      className={cn(
        "flex w-full items-start gap-3 rounded-xl border-l-[3px] px-3 py-2.5 text-left transition hover:brightness-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold",
        TIPOS_AGENDA[c.tipo].bloco,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{c.titulo}</p>
        <p className="num mt-0.5 flex items-center gap-1 text-xs opacity-75">
          <Clock className="h-3 w-3" aria-hidden />
          {mostrarData
            ? `${format(parseISO(c.data), "EEE, d MMM", { locale: ptBR }).replace(".", "")} · `
            : ""}
          {horaCurta(c.inicio)} – {horaCurta(c.fim)}
        </p>
        {c.detalhe ? <p className="mt-0.5 truncate text-xs opacity-75">{c.detalhe}</p> : null}
      </div>
      {c.selo ? <Selo texto={c.selo} /> : null}
    </button>
  );
}

/** Detalhe de um compromisso, com atalho para a tela de origem. */
export function CompromissoDialog({
  compromisso: c,
  onFechar,
}: {
  compromisso: Compromisso | null;
  onFechar: () => void;
}) {
  const classeLink =
    "inline-flex items-center gap-1.5 text-sm font-medium text-jt-gold hover:underline";
  return (
    <Dialog open={c != null} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="border-jt-line bg-jt-panel text-jt-text sm:max-w-md">
        {c ? (
          <>
            <DialogHeader>
              <span
                className={cn(
                  "inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                  TIPOS_AGENDA[c.tipo].bloco,
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", TIPOS_AGENDA[c.tipo].ponto)} />
                {TIPOS_AGENDA[c.tipo].rotulo}
              </span>
              <DialogTitle className="font-display text-xl">{c.titulo}</DialogTitle>
              <DialogDescription className="text-jt-muted first-letter:uppercase">
                {format(parseISO(c.data), "EEEE, d 'de' MMMM", { locale: ptBR })} ·{" "}
                <span className="num">
                  {horaCurta(c.inicio)} – {horaCurta(c.fim)}
                </span>
              </DialogDescription>
            </DialogHeader>
            {c.detalhe ? <p className="text-sm text-jt-text">{c.detalhe}</p> : null}
            {c.selo ? (
              <p>
                <Selo texto={c.selo} />
              </p>
            ) : null}
            {c.atividadeId ? (
              <Link
                to="/atividades/lista/$atividadeId"
                params={{ atividadeId: c.atividadeId }}
                className={classeLink}
                onClick={onFechar}
              >
                Abrir a atividade <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : c.rota ? (
              <Link to={c.rota} className={classeLink} onClick={onFechar}>
                {c.tipo === "escala"
                  ? "Ver minhas escalas"
                  : c.tipo === "horario"
                    ? "Agendar este horário"
                    : "Abrir"}{" "}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : null}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
