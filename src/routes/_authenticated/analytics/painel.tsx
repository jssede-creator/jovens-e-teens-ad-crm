import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, CalendarCheck, Percent, UserMinus } from "lucide-react";
import { useMemo } from "react";

import { BadgeNivel, PeriodoSeletor } from "@/components/crm/analytics";
import { GraficoFontes } from "@/components/crm/grafico-fontes";
import { AvatarIniciais, Bloco, PageHeader, StatCard, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { useAnalytics } from "@/hooks/use-analytics";
import {
  ativosPorGrupo,
  erroAnalytics,
  faixaEtaria,
  FAIXAS_ETARIAS,
  NIVEIS,
  ORDEM_NIVEIS,
  PERIODOS,
  presencasPorMes,
  type PerfilPessoa,
  type Periodo,
} from "@/lib/analytics";
import { iniciais } from "@/lib/ebd";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { usePreferencia } from "@/lib/preferencias";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/analytics/painel")({
  head: () => ({
    meta: [
      { title: "Analytics — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Engajamento dos membros em EBD, eventos e ensaios." },
      { property: "og:title", content: "Analytics — AD CRM" },
      {
        property: "og:description",
        content: "Engajamento dos membros em EBD, eventos e ensaios.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AnalyticsPainel,
});

const COR_NIVEL: Record<string, string> = {
  engajado: "bg-jt-success",
  ocasional: "bg-jt-gold",
  afastado: "bg-amber-500",
  sem_registro: "bg-jt-line",
};

function AnalyticsPainel() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "analytics" }, acesso);
  const [periodo, setPeriodo] = usePreferencia<`${Periodo}`>(
    "analytics",
    "periodo",
    "6",
    PERIODOS.map(String) as `${Periodo}`[],
  );
  const meses = Number(periodo) as Periodo;
  const consulta = useAnalytics(meses, pode);

  const calculos = useMemo(() => {
    const d = consulta.data;
    if (!d) return null;
    const lista = d.perfis;
    const ativos = lista.filter((p) => p.presencas > 0);
    const presencas = lista.reduce((s, p) => s + p.presencas, 0);
    const oportunidades = lista.reduce((s, p) => s + p.oportunidades, 0);
    const porNivel = Object.fromEntries(
      ORDEM_NIVEIS.map((n) => [n, lista.filter((p) => p.nivel === n).length]),
    ) as Record<string, number>;
    return {
      total: lista.length,
      ativos: ativos.length,
      presencas,
      comparecimento: oportunidades ? Math.round((presencas / oportunidades) * 100) : null,
      mediaPorAtivo: ativos.length ? (presencas / ativos.length).toFixed(1).replace(".", ",") : "0",
      porNivel,
      mensal: presencasPorMes(d.participacoes, d.desde),
      congregacoes: ativosPorGrupo(lista, (p) => p.membro.congregacao),
      faixas: ativosPorGrupo(
        lista,
        (p) => faixaEtaria(p.membro.data_nascimento),
        FAIXAS_ETARIAS.map((f) => f.rotulo),
      ),
      afastados: lista
        .filter((p) => p.nivel === "afastado")
        .sort((a, b) => (a.ultima ?? "").localeCompare(b.ultima ?? ""))
        .slice(0, 8),
      destaques: [...ativos]
        .sort((a, b) => b.presencas - a.presencas || (b.taxa ?? 0) - (a.taxa ?? 0))
        .slice(0, 8),
    };
  }, [consulta.data]);

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Analytics" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Analytics" />
        <SemPermissao mensagem="Sua conta não tem a permissão “Ver Analytics”. Peça a um administrador em Configurações › Usuários." />
      </>
    );
  }

  const c = calculos;
  const carregando = consulta.isLoading;

  return (
    <>
      <PageHeader
        titulo="Analytics"
        descricao="Participação dos membros em EBD, eventos, ensaios e Papo reto, cruzada por pessoa."
        acoes={
          <PeriodoSeletor valor={meses} onChange={(p) => setPeriodo(String(p) as `${Periodo}`)} />
        }
      />

      {consulta.error ? (
        <p className="mb-4 rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-coral">
          {erroAnalytics(consulta.error) ?? mensagemErro(consulta.error)}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icone={Activity}
          rotulo="Membros ativos"
          valor={carregando || !c ? "—" : `${c.ativos} de ${c.total}`}
          rodape={
            carregando || !c
              ? " "
              : `${c.total ? Math.round((c.ativos / c.total) * 100) : 0}% participaram pelo menos uma vez`
          }
        />
        <StatCard
          icone={Percent}
          rotulo="Comparecimento"
          valor={carregando || c?.comparecimento == null ? "—" : `${c.comparecimento}%`}
          rodape="Presenças sobre chamadas e inscrições"
        />
        <StatCard
          icone={CalendarCheck}
          rotulo="Presenças no período"
          valor={carregando || !c ? "—" : String(c.presencas)}
          rodape={carregando || !c ? " " : `Média de ${c.mediaPorAtivo} por membro ativo`}
        />
        <StatCard
          icone={UserMinus}
          rotulo="Afastados"
          valor={carregando || !c ? "—" : String(c.porNivel["afastado"] ?? 0)}
          rodape={`Sem participar há mais de 60 dias`}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Bloco
          titulo="Presenças por mês"
          descricao="Cada presença registrada, por fonte"
          className="lg:col-span-2"
        >
          {carregando || !c ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : c.presencas === 0 ? (
            <VazioBloco>
              Nenhuma presença no período. As presenças vêm das chamadas da EBD, do check-in dos
              eventos e das conversas concluídas do Papo reto.
            </VazioBloco>
          ) : (
            <GraficoFontes dados={c.mensal} />
          )}
        </Bloco>

        <Bloco titulo="Engajamento" descricao="Membros por nível no período">
          {carregando || !c ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (
            <ul className="space-y-3">
              {ORDEM_NIVEIS.map((n) => {
                const total = c.porNivel[n] ?? 0;
                const pct = c.total ? Math.round((total / c.total) * 100) : 0;
                return (
                  <li key={n}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                      <span className="text-jt-text" title={NIVEIS[n].descricao}>
                        {NIVEIS[n].rotulo}
                      </span>
                      <span className="num text-xs text-jt-muted">
                        <span className="font-medium text-jt-text">{total}</span> ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-jt-panel-2">
                      <div
                        className={cn("h-full rounded-full", COR_NIVEL[n])}
                        style={{ width: `${pct}%`, opacity: total ? 1 : 0 }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-jt-muted">{NIVEIS[n].descricao}.</p>
                  </li>
                );
              })}
            </ul>
          )}
        </Bloco>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Bloco titulo="Por congregação" descricao="Membros que participaram no período">
          {carregando || !c ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (
            <BarrasAtivos itens={c.congregacoes} vazio="Nenhum membro cadastrado." />
          )}
        </Bloco>
        <Bloco titulo="Por faixa etária" descricao="Membros que participaram no período">
          {carregando || !c ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (
            <BarrasAtivos itens={c.faixas} vazio="Nenhum membro cadastrado." />
          )}
        </Bloco>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Bloco
          titulo="Afastados"
          descricao="Há mais tempo sem participar, primeiro"
          acao={
            <Link
              to="/analytics/pessoas"
              className="text-xs font-medium text-jt-gold hover:underline"
            >
              Ver todos
            </Link>
          }
        >
          <ListaPessoas
            carregando={carregando}
            pessoas={c?.afastados ?? []}
            vazio="Ninguém afastado no período."
            detalhe={(p) =>
              p.ultima ? `Última presença ${dataParaBR(p.ultima)}` : "Nunca presente no período"
            }
          />
        </Bloco>
        <Bloco titulo="Mais presentes" descricao="Quem mais participou no período">
          <ListaPessoas
            carregando={carregando}
            pessoas={c?.destaques ?? []}
            vazio="Nenhuma presença no período."
            detalhe={(p) =>
              `${p.presencas} presença${p.presencas === 1 ? "" : "s"}${p.taxa != null ? ` · ${p.taxa}% de comparecimento` : ""}`
            }
          />
        </Bloco>
      </div>
    </>
  );
}

function BarrasAtivos({
  itens,
  vazio,
}: {
  itens: { rotulo: string; ativos: number; total: number }[];
  vazio: string;
}) {
  if (itens.every((i) => i.total === 0)) return <VazioBloco>{vazio}</VazioBloco>;
  return (
    <ul className="space-y-3">
      {itens.map((i) => {
        const pct = i.total ? Math.round((i.ativos / i.total) * 100) : 0;
        return (
          <li key={i.rotulo}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate text-jt-text">{i.rotulo}</span>
              <span className="num shrink-0 text-xs text-jt-muted">
                <span className="font-medium text-jt-text">{i.ativos}</span> de {i.total} ({pct}%)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-jt-panel-2">
              <div
                className="h-full rounded-full bg-jt-gold"
                style={{ width: `${pct}%`, opacity: i.ativos ? 1 : 0 }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ListaPessoas({
  carregando,
  pessoas,
  vazio,
  detalhe,
}: {
  carregando: boolean;
  pessoas: PerfilPessoa[];
  vazio: string;
  detalhe: (p: PerfilPessoa) => string;
}) {
  if (carregando) return <VazioBloco>Carregando…</VazioBloco>;
  if (pessoas.length === 0) return <VazioBloco>{vazio}</VazioBloco>;
  return (
    <ul className="divide-y divide-jt-line">
      {pessoas.map((p) => (
        <li key={p.membro.id} className="py-2.5 first:pt-0 last:pb-0">
          <Link
            to="/analytics/pessoas/$cadastroId"
            params={{ cadastroId: p.membro.id }}
            className="group flex items-center gap-3"
          >
            <AvatarIniciais texto={iniciais(p.membro.nome)} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-jt-text group-hover:text-jt-gold">
                {p.membro.nome}
              </p>
              <p className="num truncate text-xs text-jt-muted">
                {p.membro.congregacao} · {detalhe(p)}
              </p>
            </div>
            <BadgeNivel nivel={p.nivel} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
