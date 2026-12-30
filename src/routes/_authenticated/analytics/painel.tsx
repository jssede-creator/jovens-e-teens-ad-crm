import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, CalendarCheck, Percent, UserMinus } from "lucide-react";
import { useMemo } from "react";

import { BadgeNivel, PeriodoSeletor, Tendencia } from "@/components/crm/analytics";
import { GraficoFontes } from "@/components/crm/grafico-fontes";
import { AvatarIniciais, Bloco, PageHeader, StatCard, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { useAnalytics } from "@/hooks/use-analytics";
import {
  ativosPorGrupo,
  comparecimentoEventos,
  diasAteAniversario,
  emQueda,
  erroAnalytics,
  faixaEtaria,
  FAIXAS_ETARIAS,
  integracao,
  NIVEIS,
  ORDEM_NIVEIS,
  PERIODOS,
  presencasPorMes,
  REGRAS_INTEGRACAO,
  resumo,
  rotuloAniversario,
  rotuloBatismo,
  rotuloCargo,
  temVidaMinisterial,
  type LinhaComparecimento,
  type NovoMembro,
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
      { title: "Panorama — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Engajamento dos membros em EBD, eventos e ensaios." },
      { property: "og:title", content: "Panorama — AD CRM" },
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

const AVISO_MIGRACAO =
  "Este indicador precisa da migração analytics_cuidado. Depois de aplicada, ele aparece aqui.";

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
    const atual = resumo(lista);
    const anterior = resumo(d.perfisAnteriores);
    const presencas = atual.presencas;
    const porNivel = Object.fromEntries(
      ORDEM_NIVEIS.map((n) => [n, lista.filter((p) => p.nivel === n).length]),
    ) as Record<string, number>;
    const novos = integracao(d);
    const ministerio = temVidaMinisterial(d.membros);
    return {
      total: lista.length,
      ativos: ativos.length,
      presencas,
      comparecimento: atual.comparecimento,
      anterior,
      temAnterior: anterior.oportunidades > 0,
      mediaPorAtivo: ativos.length ? (presencas / ativos.length).toFixed(1).replace(".", ",") : "0",
      porNivel,
      queda: emQueda(lista, d.perfisAnteriores).sort((a, b) =>
        (a.ultima ?? "").localeCompare(b.ultima ?? ""),
      ),
      novos,
      eventos: comparecimentoEventos(d.participacoes),
      ministerio,
      batismo: ministerio
        ? ativosPorGrupo(lista, (p) => rotuloBatismo(p.membro), [
            "Batizados nas águas",
            "Ainda não batizados",
          ])
        : [],
      cargos: ministerio ? ativosPorGrupo(lista, (p) => rotuloCargo(p.membro)) : [],
      aniversariantes: lista
        .map((p) => ({ p, dias: diasAteAniversario(p.membro.data_nascimento) }))
        .filter(
          (x): x is { p: PerfilPessoa; dias: number } =>
            x.dias != null && x.dias <= 30 && x.p.nivel === "afastado",
        )
        .sort((a, b) => a.dias - b.dias),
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
        <PageHeader titulo="Panorama" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Panorama" />
        <SemPermissao mensagem="Sua conta não tem a permissão “Ver acompanhamento”. Peça a um administrador em Configurações › Usuários." />
      </>
    );
  }

  const c = calculos;
  const carregando = consulta.isLoading;

  return (
    <>
      <PageHeader
        titulo="Panorama"
        descricao="Participação dos membros em EBD, eventos, ensaios, Papo reto e atividades fixas, cruzada por pessoa."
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
            carregando || !c ? (
              " "
            ) : (
              <>
                {c.total ? Math.round((c.ativos / c.total) * 100) : 0}% participaram pelo menos uma
                vez
                <br />
                <Tendencia atual={c.ativos} anterior={c.temAnterior ? c.anterior.ativos : null} />
              </>
            )
          }
        />
        <StatCard
          icone={Percent}
          rotulo="Comparecimento"
          valor={carregando || c?.comparecimento == null ? "—" : `${c.comparecimento}%`}
          rodape={
            carregando || !c ? (
              "Presenças sobre chamadas e inscrições"
            ) : (
              <>
                Presenças sobre chamadas e inscrições
                <br />
                <Tendencia
                  atual={c.comparecimento}
                  anterior={c.anterior.comparecimento}
                  unidade=" p.p."
                />
              </>
            )
          }
        />
        <StatCard
          icone={CalendarCheck}
          rotulo="Presenças no período"
          valor={carregando || !c ? "—" : String(c.presencas)}
          rodape={
            carregando || !c ? (
              " "
            ) : (
              <>
                Média de {c.mediaPorAtivo} por membro ativo
                <br />
                <Tendencia
                  atual={c.presencas}
                  anterior={c.temAnterior ? c.anterior.presencas : null}
                />
              </>
            )
          }
        />
        <StatCard
          icone={UserMinus}
          rotulo="Afastados"
          valor={carregando || !c ? "—" : String(c.porNivel["afastado"] ?? 0)}
          rodape={
            carregando || !c ? (
              "Sem participar há mais de 60 dias"
            ) : (
              <>
                Sem participar há mais de 60 dias
                <br />
                <Tendencia
                  atual={c.porNivel["afastado"] ?? 0}
                  anterior={c.temAnterior ? c.anterior.afastados : null}
                  melhorQuando="desce"
                />
              </>
            )
          }
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Bloco
          titulo="Integração de novos membros"
          descricao={`Cadastrados nos últimos ${REGRAS_INTEGRACAO.diasNovo} dias com presença em até ${REGRAS_INTEGRACAO.diasPrazo} dias`}
        >
          {carregando || !c ? <VazioBloco>Carregando…</VazioBloco> : <Integracao novos={c.novos} />}
        </Bloco>
        <Bloco
          titulo="Em queda"
          descricao="Engajados no período anterior que agora participam pouco"
          acao={
            <Link
              to="/analytics/cuidado"
              className="text-xs font-medium text-jt-gold hover:underline"
            >
              Cuidado pastoral
            </Link>
          }
        >
          <ListaPessoas
            carregando={carregando}
            pessoas={(c?.queda ?? []).slice(0, 6)}
            vazio="Ninguém deixou de participar em relação ao período anterior."
            detalhe={(p) =>
              p.ultima ? `Última presença ${dataParaBR(p.ultima)}` : "Sem presença no período"
            }
          />
        </Bloco>
        <Bloco
          titulo="Aniversariantes afastados"
          descricao="Fazem aniversário nos próximos 30 dias: um bom motivo para procurar"
        >
          <ListaPessoas
            carregando={carregando}
            pessoas={(c?.aniversariantes ?? []).slice(0, 6).map((x) => x.p)}
            vazio="Nenhum afastado faz aniversário nos próximos 30 dias."
            detalhe={(p) => rotuloAniversario(diasAteAniversario(p.membro.data_nascimento) ?? 0)}
          />
        </Bloco>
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

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Bloco
          titulo="Eventos por categoria"
          descricao="Inscritos que compareceram, em eventos e ensaios já realizados"
        >
          {carregando || !c ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : !c.eventos ? (
            <VazioBloco>{AVISO_MIGRACAO}</VazioBloco>
          ) : (
            <div className="space-y-5">
              <BarrasComparecimento
                itens={c.eventos.categorias}
                vazio="Nenhuma inscrição em evento realizado no período."
              />
              {c.eventos.categorias.length > 0 ? (
                <div className="border-t border-jt-line pt-4">
                  <p className="mb-3 text-xs font-medium text-jt-muted">Gratuitos e pagos</p>
                  <BarrasComparecimento itens={c.eventos.taxa} vazio="" />
                </div>
              ) : null}
            </div>
          )}
        </Bloco>
        <Bloco titulo="Por vida ministerial" descricao="Membros que participaram no período">
          {carregando || !c ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : !c.ministerio ? (
            <VazioBloco>{AVISO_MIGRACAO}</VazioBloco>
          ) : (
            <div className="space-y-5">
              <BarrasAtivos itens={c.batismo} vazio="Nenhum membro cadastrado." />
              <div className="border-t border-jt-line pt-4">
                <p className="mb-3 text-xs font-medium text-jt-muted">Por cargo</p>
                <BarrasAtivos itens={c.cargos} vazio="Nenhum membro cadastrado." />
              </div>
            </div>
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

function Integracao({ novos }: { novos: NovoMembro[] }) {
  if (novos.length === 0) {
    return (
      <VazioBloco>Ninguém se cadastrou nos últimos {REGRAS_INTEGRACAO.diasNovo} dias.</VazioBloco>
    );
  }
  const integrados = novos.filter((n) => n.situacao === "integrado").length;
  const noPrazo = novos.filter((n) => n.situacao === "no_prazo").length;
  const sem = novos.filter((n) => n.situacao === "sem_participar");
  const avaliados = integrados + sem.length;
  const pct = avaliados ? Math.round((integrados / avaliados) * 100) : null;
  return (
    <div>
      <p className="num font-display text-3xl font-bold leading-none text-jt-text">
        {pct == null ? "—" : `${pct}%`}
      </p>
      <p className="mt-1.5 text-xs text-jt-muted">
        {integrados} de {avaliados} novos membros participaram no primeiro mês
        {noPrazo ? `; ${noPrazo} ainda estão dentro do prazo` : ""}.
      </p>
      {sem.length > 0 ? (
        <ul className="mt-4 divide-y divide-jt-line border-t border-jt-line">
          {sem.slice(0, 4).map((n) => (
            <li key={n.membro.id} className="py-2">
              <Link
                to="/analytics/pessoas/$cadastroId"
                params={{ cadastroId: n.membro.id }}
                className="group flex items-center justify-between gap-2 text-sm"
              >
                <span className="truncate text-jt-text group-hover:text-jt-gold">
                  {n.membro.nome}
                </span>
                <span className="num shrink-0 text-xs text-jt-muted">
                  há {n.diasDesdeCadastro} dias, sem presença
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function BarrasComparecimento({ itens, vazio }: { itens: LinhaComparecimento[]; vazio: string }) {
  if (itens.every((i) => i.oportunidades === 0)) {
    return vazio ? <VazioBloco>{vazio}</VazioBloco> : null;
  }
  return (
    <ul className="space-y-3">
      {itens.map((i) => (
        <li key={i.rotulo}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-jt-text">{i.rotulo}</span>
            <span className="num shrink-0 text-xs text-jt-muted">
              <span className="font-medium text-jt-text">{i.presencas}</span> de {i.oportunidades}{" "}
              inscritos ({i.taxa ?? 0}%)
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-jt-panel-2">
            <div
              className="h-full rounded-full bg-jt-gold"
              style={{ width: `${i.taxa ?? 0}%`, opacity: i.presencas ? 1 : 0 }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
