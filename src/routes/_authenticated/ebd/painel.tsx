import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CalendarPlus, ClipboardList, GraduationCap, TrendingUp, Users } from "lucide-react";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PillButton } from "@/components/cadastro/ui";
import { AvatarFoto, Bloco, PageHeader, StatCard, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import { diasAtras, hojeISO, iniciais, nivelFrequencia, semanaDe, trimestres } from "@/lib/ebd";
import { dataParaBR, hora } from "@/lib/formato";
import { useFotosMembros } from "@/lib/fotos";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/ebd/painel")({
  head: () => ({
    meta: [
      { title: "Painel da EBD — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Resumo das turmas e da frequência." },
      { property: "og:title", content: "Painel da EBD — AD CRM" },
      { property: "og:description", content: "Resumo das turmas e da frequência." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: EbdPainel,
});

/** Quantas aulas seguidas sem presença colocam o aluno na lista de atenção. */
/** Padrão de faltas seguidas quando a classe ainda não tem um número próprio. */
const FALTAS_SEGUIDAS = 3;
/** Quantos dias de chamada o gráfico de frequência mostra. */
const DIAS_NO_GRAFICO = 12;

const COR_NIVEL = {
  alto: "bg-jt-success",
  medio: "bg-jt-gold",
  baixo: "bg-jt-coral",
} as const;

function EbdPainel() {
  const navigate = useNavigate();
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "ebd" }, acesso);
  const fotos = useFotosMembros(pode).data;
  const [aba, setAba] = useState<"hoje" | "proximas">("hoje");

  const consulta = useQuery({
    queryKey: ["ebd-painel"],
    enabled: pode,
    queryFn: async () => {
      const t = trimestres();
      const semana = semanaDe();
      const [turmas, matriculas, aulas, frequencia, cadastros] = await Promise.all([
        // "*" traz faltas_para_alerta quando a migração alerta_ausencia já foi aplicada.
        supabase.from("ebd_turmas").select("*"),
        supabase.from("ebd_matriculas").select("id, turma_id, cadastro_id, created_at"),
        supabase.from("ebd_aulas").select("id, turma_id, nome, data, hora_inicio, hora_fim"),
        // "*" traz o papel quando a migração alerta_ausencia já foi aplicada.
        supabase.from("ebd_frequencia").select("*"),
        supabase.from("cadastros").select("id, nome_completo"),
      ]);
      for (const r of [turmas, matriculas, aulas, frequencia, cadastros]) {
        if (r.error) throw r.error;
      }

      const listaTurmas = turmas.data ?? [];
      const listaMatriculas = matriculas.data ?? [];
      const listaAulas = aulas.data ?? [];
      // Presença de professor não entra nos números dos alunos.
      const listaFreq = (frequencia.data ?? []).filter(
        (f) => (f as { papel?: string }).papel !== "professor",
      );
      const nomeTurma = new Map(listaTurmas.map((t2) => [t2.id, t2.nome]));
      const limiteTurma = new Map(
        listaTurmas.map((t2) => [
          t2.id,
          (t2 as { faltas_para_alerta?: number }).faltas_para_alerta ?? FALTAS_SEGUIDAS,
        ]),
      );
      const nomePessoa = new Map((cadastros.data ?? []).map((c) => [c.id, c.nome_completo]));
      const hoje = hojeISO();

      const noPeriodo = (data: string, inicio: string, fim: string) =>
        data >= inicio && data <= fim;
      const percentual = (linhas: typeof listaFreq) => {
        if (linhas.length === 0) return null;
        return Math.round((linhas.filter((l) => l.presente).length / linhas.length) * 100);
      };
      const doTrimestre = listaFreq.filter((f) => noPeriodo(f.data, t.atualInicio, t.atualFim));

      // Frequência de cada dia em que houve chamada (todas as classes juntas).
      const porDia = new Map<string, { presentes: number; total: number }>();
      for (const f of listaFreq) {
        const dia = porDia.get(f.data) ?? { presentes: 0, total: 0 };
        dia.total += 1;
        if (f.presente) dia.presentes += 1;
        porDia.set(f.data, dia);
      }
      const evolucao = [...porDia.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-DIAS_NO_GRAFICO)
        .map(([data, v]) => ({
          data,
          rotulo: `${data.slice(8, 10)}/${data.slice(5, 7)}`,
          percentual: Math.round((v.presentes / v.total) * 100),
          presentes: v.presentes,
          total: v.total,
        }));

      // Aulas que já passaram (últimos 30 dias) e ainda não têm chamada.
      const chamadasFeitas = new Set(listaFreq.map((f) => `${f.turma_id}|${f.data}`));
      const pendentes = listaAulas
        .filter((a) => a.data < hoje && a.data >= diasAtras(30))
        .filter((a) => !chamadasFeitas.has(`${a.turma_id}|${a.data}`))
        .sort((a, b) => b.data.localeCompare(a.data))
        .map((a) => ({ ...a, turma: nomeTurma.get(a.turma_id) ?? "—" }));

      // Alunos matriculados cujas últimas chamadas na classe foram todas falta.
      const ausentes: { id: string; nome: string; turma: string; ultimaPresenca: string | null }[] =
        [];
      for (const m of listaMatriculas) {
        const historico = listaFreq
          .filter((f) => f.turma_id === m.turma_id && f.cadastro_id === m.cadastro_id)
          .sort((a, b) => b.data.localeCompare(a.data));
        const limite = limiteTurma.get(m.turma_id) ?? FALTAS_SEGUIDAS;
        const ultimas = historico.slice(0, limite);
        if (ultimas.length < limite || ultimas.some((f) => f.presente)) continue;
        ausentes.push({
          id: m.cadastro_id,
          nome: nomePessoa.get(m.cadastro_id) ?? "Aluno",
          turma: nomeTurma.get(m.turma_id) ?? "—",
          ultimaPresenca: historico.find((f) => f.presente)?.data ?? null,
        });
      }
      ausentes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return {
        matriculados: new Set(listaMatriculas.map((m) => m.cadastro_id)).size,
        matriculadosNovos: listaMatriculas.filter((m) => m.created_at.slice(0, 10) >= diasAtras(30))
          .length,
        frequenciaAtual: percentual(doTrimestre),
        frequenciaAnterior: percentual(
          listaFreq.filter((f) => noPeriodo(f.data, t.anteriorInicio, t.anteriorFim)),
        ),
        turmas: listaTurmas.length,
        congregacoes: new Set(listaTurmas.map((t2) => t2.congregacao_id)).size,
        aulasSemana: listaAulas.filter((a) => noPeriodo(a.data, semana.inicio, semana.fim)).length,
        aulasHoje: listaAulas
          .filter((a) => a.data === hoje)
          .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
          .map((a) => ({ ...a, turma: nomeTurma.get(a.turma_id) ?? "—" })),
        proximas: listaAulas
          .filter((a) => a.data > hoje)
          .sort(
            (a, b) => a.data.localeCompare(b.data) || a.hora_inicio.localeCompare(b.hora_inicio),
          )
          .slice(0, 6)
          .map((a) => ({ ...a, turma: nomeTurma.get(a.turma_id) ?? "—" })),
        evolucao,
        pendentes,
        ausentes,
        porTurma: listaTurmas
          .map((t2) => {
            const linhas = doTrimestre.filter((f) => f.turma_id === t2.id);
            return {
              id: t2.id,
              nome: t2.nome,
              matriculados: listaMatriculas.filter((m) => m.turma_id === t2.id).length,
              chamadas: new Set(linhas.map((l) => l.data)).size,
              percentual: percentual(linhas),
            };
          })
          .sort((a, b) => (b.percentual ?? -1) - (a.percentual ?? -1)),
      };
    },
  });

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Painel da EBD" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Painel da EBD" />
        <SemPermissao mensagem="Sua conta não tem permissão de liderança para ver a EBD." />
      </>
    );
  }

  const d = consulta.data;
  const carregando = consulta.isLoading;
  const aulasDaAba = aba === "hoje" ? (d?.aulasHoje ?? []) : (d?.proximas ?? []);
  const variacao =
    d?.frequenciaAtual != null && d.frequenciaAnterior != null
      ? d.frequenciaAtual - d.frequenciaAnterior
      : null;

  return (
    <>
      <PageHeader
        titulo="Painel da EBD"
        descricao="Frequência das classes, aulas da semana e quem precisa de atenção."
        acoes={
          <>
            <PillButton
              variante="outline"
              onClick={() => navigate({ to: "/ebd/classes" })}
              className="h-9 rounded-full px-4 text-[13px]"
            >
              <GraduationCap className="h-4 w-4" aria-hidden /> Ver classes
            </PillButton>
            <PillButton
              onClick={() => navigate({ to: "/ebd/cadastrar-aulas" })}
              className="h-9 rounded-full px-4 text-[13px]"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden /> Cadastrar aula
            </PillButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icone={Users}
          rotulo="Alunos matriculados"
          valor={carregando ? "—" : String(d?.matriculados ?? 0)}
          rodape={
            carregando
              ? " "
              : d?.matriculadosNovos
                ? `+${d.matriculadosNovos} matrículas nos últimos 30 dias`
                : "Nenhuma matrícula nova nos últimos 30 dias"
          }
        />
        <StatCard
          icone={TrendingUp}
          rotulo="Frequência do trimestre"
          valor={carregando || d?.frequenciaAtual == null ? "—" : `${d.frequenciaAtual}%`}
          rodape={
            carregando
              ? " "
              : d?.frequenciaAtual == null
                ? "Nenhuma chamada neste trimestre"
                : variacao == null
                  ? "Sem chamada no trimestre anterior"
                  : variacao === 0
                    ? "Igual ao trimestre anterior"
                    : `${variacao > 0 ? "+" : ""}${variacao} pontos em relação ao trimestre anterior`
          }
        >
          <div
            className="mt-4 h-1.5 overflow-hidden rounded-full bg-jt-panel-2"
            role="progressbar"
            aria-valuenow={d?.frequenciaAtual ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Frequência do trimestre"
          >
            <div
              className="h-full rounded-full bg-jt-gold transition-[width] duration-500"
              style={{ width: `${d?.frequenciaAtual ?? 0}%` }}
            />
          </div>
        </StatCard>
        <StatCard
          icone={GraduationCap}
          rotulo="Classes ativas"
          valor={carregando ? "—" : String(d?.turmas ?? 0)}
          rodape={
            carregando
              ? " "
              : `${d?.aulasSemana ?? 0} aula(s) esta semana em ${d?.congregacoes ?? 0} congregação(ões)`
          }
        />
        <StatCard
          icone={ClipboardList}
          rotulo="Chamadas pendentes"
          valor={carregando ? "—" : String(d?.pendentes.length ?? 0)}
          rodape={
            carregando
              ? " "
              : d?.pendentes.length
                ? "Aulas dos últimos 30 dias sem chamada"
                : "Todas as chamadas em dia"
          }
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Bloco
          titulo="Frequência por dia de aula"
          descricao={`Presença nas últimas ${DIAS_NO_GRAFICO} chamadas, todas as classes juntas`}
          className="lg:col-span-2"
        >
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (d?.evolucao.length ?? 0) === 0 ? (
            <VazioBloco>A frequência aparece aqui depois da primeira chamada.</VazioBloco>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={d?.evolucao ?? []}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="frequencia-ebd" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--jt-gold)" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="var(--jt-gold)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--jt-line)" />
                  <XAxis
                    dataKey="rotulo"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "var(--jt-muted)", fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(v: number) => `${v}%`}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "var(--jt-muted)", fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--jt-line)" }}
                    content={({ active, payload }) => {
                      const p = payload?.[0]?.payload as
                        | { data: string; percentual: number; presentes: number; total: number }
                        | undefined;
                      if (!active || !p) return null;
                      return (
                        <div className="rounded-lg border border-jt-line bg-jt-panel px-3 py-2 text-xs shadow-md">
                          <p className="font-medium text-jt-text">{dataParaBR(p.data)}</p>
                          <p className="text-jt-muted">
                            {p.percentual}% de presença ({p.presentes} de {p.total})
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="percentual"
                    stroke="var(--jt-gold)"
                    strokeWidth={2}
                    fill="url(#frequencia-ebd)"
                    dot={{ r: 3, strokeWidth: 0, fill: "var(--jt-gold)" }}
                    activeDot={{ r: 5, strokeWidth: 0, fill: "var(--jt-gold)" }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Bloco>

        <Bloco
          titulo="Aulas"
          acao={
            <Link to="/calendario" className="text-xs font-medium text-jt-gold hover:underline">
              Ver calendário
            </Link>
          }
        >
          <div className="mb-4 inline-flex rounded-full border border-jt-line bg-jt-panel-2 p-1">
            {(
              [
                ["hoje", "Hoje", d?.aulasHoje.length ?? 0],
                ["proximas", "Próximas", d?.proximas.length ?? 0],
              ] as const
            ).map(([chave, rotulo, contagem]) => (
              <button
                key={chave}
                type="button"
                aria-pressed={aba === chave}
                onClick={() => setAba(chave)}
                className={cn(
                  "inline-flex min-h-8 items-center gap-2 rounded-full px-4 text-xs font-medium transition",
                  aba === chave ? "bg-jt-blue text-white" : "text-jt-muted hover:text-jt-text",
                )}
              >
                {rotulo}
                <span className="num opacity-70">{contagem}</span>
              </button>
            ))}
          </div>

          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : aulasDaAba.length === 0 ? (
            <VazioBloco>
              {aba === "hoje" ? "Nenhuma aula hoje." : "Nenhuma aula futura cadastrada."}
            </VazioBloco>
          ) : (
            <ul className="divide-y divide-jt-line">
              {aulasDaAba.map((a) => (
                <li key={a.id} className="py-2.5 first:pt-0 last:pb-0">
                  <Link
                    to="/ebd/classes/$turmaId"
                    params={{ turmaId: a.turma_id }}
                    className="group flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-jt-text group-hover:text-jt-gold">
                        {a.nome}
                      </p>
                      <p className="truncate text-xs text-jt-muted">{a.turma}</p>
                    </div>
                    <p className="num shrink-0 text-right text-xs text-jt-muted">
                      {aba === "proximas" ? (
                        <span className="block text-jt-text">{dataParaBR(a.data)}</span>
                      ) : null}
                      {hora(a.hora_inicio)}–{hora(a.hora_fim)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Bloco>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Bloco titulo="Frequência por classe" descricao="Presença neste trimestre">
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (d?.porTurma.length ?? 0) === 0 ? (
            <VazioBloco>Nenhuma classe cadastrada.</VazioBloco>
          ) : (
            <ul className="space-y-3">
              {d?.porTurma.map((t) => (
                <li key={t.id}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <Link
                      to="/ebd/classes/$turmaId"
                      params={{ turmaId: t.id }}
                      className="truncate text-jt-text hover:text-jt-gold"
                    >
                      {t.nome}
                    </Link>
                    <span className="num shrink-0 text-xs text-jt-muted">
                      {t.percentual == null ? (
                        "sem chamada"
                      ) : (
                        <>
                          <span className="font-medium text-jt-text">{t.percentual}%</span> ·{" "}
                          {t.chamadas} chamada{t.chamadas === 1 ? "" : "s"}
                        </>
                      )}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-jt-panel-2">
                    {t.percentual != null ? (
                      <div
                        className={cn(
                          "h-full rounded-full",
                          COR_NIVEL[nivelFrequencia(t.percentual)],
                        )}
                        style={{ width: `${Math.max(t.percentual, 2)}%` }}
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Bloco>

        <Bloco
          titulo="Alunos ausentes"
          descricao="Chegaram ao limite de faltas seguidas definido em cada classe"
        >
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (d?.ausentes.length ?? 0) === 0 ? (
            <VazioBloco>Nenhum aluno chegou ao limite de faltas seguidas da classe.</VazioBloco>
          ) : (
            <ul className="-mr-2 max-h-72 divide-y divide-jt-line overflow-y-auto pr-2">
              {d?.ausentes.map((a) => (
                <li
                  key={`${a.id}-${a.turma}`}
                  className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <AvatarFoto
                    url={fotos?.get(a.id) ?? null}
                    nome={a.nome}
                    iniciais={iniciais(a.nome)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-jt-text">{a.nome}</p>
                    <p className="truncate text-xs text-jt-muted">{a.turma}</p>
                  </div>
                  <span className="shrink-0 text-right text-xs text-jt-muted">
                    {a.ultimaPresenca ? (
                      <>
                        Última presença
                        <span className="num block text-jt-text">
                          {dataParaBR(a.ultimaPresenca)}
                        </span>
                      </>
                    ) : (
                      "Nunca presente"
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Bloco>

        <Bloco titulo="Chamadas pendentes" descricao="Aulas que já aconteceram e estão sem chamada">
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (d?.pendentes.length ?? 0) === 0 ? (
            <VazioBloco>Todas as chamadas dos últimos 30 dias foram feitas.</VazioBloco>
          ) : (
            <ul className="-mr-2 max-h-72 divide-y divide-jt-line overflow-y-auto pr-2">
              {d?.pendentes.map((a) => (
                <li key={a.id} className="py-2.5 first:pt-0 last:pb-0">
                  <Link
                    to="/ebd/classes/$turmaId"
                    params={{ turmaId: a.turma_id }}
                    className="group flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-jt-text group-hover:text-jt-gold">
                        {a.turma}
                      </p>
                      <p className="truncate text-xs text-jt-muted">{a.nome}</p>
                    </div>
                    <span className="num shrink-0 text-xs text-jt-muted">{dataParaBR(a.data)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Bloco>
      </div>
    </>
  );
}
