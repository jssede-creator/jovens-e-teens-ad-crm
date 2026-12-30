import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Cake,
  CalendarClock,
  ClipboardCheck,
  MessageCircle,
  Sparkles,
  Ticket,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { PillButton } from "@/components/cadastro/ui";
import { AprovacoesEventos } from "@/components/crm/aprovacoes-eventos";
import { EventoCard } from "@/components/crm/evento-card";
import { InstalarAppAviso } from "@/components/crm/instalar-app";
import { MinhasEscalasResumo } from "@/components/crm/minhas-escalas";
import { Bloco } from "@/components/crm/pagina";
import { useAcesso } from "@/hooks/use-acesso";
import { useSituacaoCadastro } from "@/hooks/use-situacao-cadastro";
import { supabase } from "@/integrations/supabase/client";
import { linkWhatsApp } from "@/lib/analytics";
import { DIAS_ANIVERSARIANTES, quandoAniversario, useAniversariantes } from "@/lib/aniversariantes";
import { registrarAuditoria } from "@/lib/auditoria";
import { useMinhasEscalas } from "@/lib/escalas";
import { hojeISO } from "@/lib/ebd";
import { carregarEventos, type Evento } from "@/lib/eventos";
import { dataParaBR, hora, mensagemErro } from "@/lib/formato";
import { itensVisiveis, navegacao, podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/inicio")({
  head: () => ({
    meta: [
      { title: "Menu inicial — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Atalhos, pendências e resumo do seu acesso." },
      { property: "og:title", content: "Menu inicial — AD CRM" },
      { property: "og:description", content: "Atalhos, pendências e resumo do seu acesso." },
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

function CartaoResumo({
  icone: Icone,
  rotulo,
  valor,
  rodape,
}: {
  icone: typeof CalendarClock;
  rotulo: string;
  valor: string;
  rodape: ReactNode;
}) {
  return (
    <div className="rounded-[20px] border border-jt-line bg-jt-panel p-4">
      <p className="flex items-center gap-2 text-xs text-jt-muted">
        <Icone className="h-4 w-4" aria-hidden />
        {rotulo}
      </p>
      <p className="num mt-1.5 truncate text-xl font-bold leading-tight text-jt-text">{valor}</p>
      <p className="mt-1 text-xs text-jt-muted">{rodape}</p>
    </div>
  );
}

/**
 * Aniversariantes dos próximos dias. Só aparece para quem tem alguém para
 * ver: liderança (todos), professores (alunos) e responsáveis (integrantes).
 */
function Aniversariantes() {
  const { data: acesso } = useAcesso();
  const consulta = useAniversariantes(Boolean(acesso));
  const lista = consulta.data ?? [];
  const veMembros = podeVer({ tipo: "modulo", modulo: "membros" }, acesso);
  if (lista.length === 0 && !(veMembros && consulta.data)) return null;

  return (
    <section>
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-jt-text">
          <Cake className="h-4 w-4 text-jt-gold" aria-hidden />
          Aniversariantes
        </h2>
        <span className="text-xs text-jt-muted">próximos {DIAS_ANIVERSARIANTES} dias</span>
      </div>
      {lista.length === 0 ? (
        <p className="rounded-[20px] border border-jt-line bg-jt-panel px-6 py-6 text-center text-sm text-jt-muted">
          Ninguém faz aniversário nos próximos {DIAS_ANIVERSARIANTES} dias.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((a) => {
            const zap = linkWhatsApp(a.telefone);
            return (
              <li
                key={a.cadastro_id}
                className={cn(
                  "flex items-center gap-3 rounded-[20px] border bg-jt-panel p-3.5",
                  a.dias === 0 ? "border-jt-gold" : "border-jt-line",
                )}
              >
                <div
                  className={cn(
                    "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-center",
                    a.dias === 0 ? "bg-jt-gold/15 text-jt-gold" : "bg-jt-panel-2 text-jt-muted",
                  )}
                >
                  <span className="num text-sm font-bold leading-none">
                    {a.proximo.slice(8, 10)}
                    <span className="block text-[10px] font-medium">
                      {MESES_CURTOS[Number(a.proximo.slice(5, 7)) - 1]}
                    </span>
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-jt-text">{a.nome}</p>
                  <p className="num truncate text-xs text-jt-muted">
                    {quandoAniversario(a)} · {a.idade} anos
                  </p>
                  <p className="truncate text-xs text-jt-muted">{a.vinculo ?? a.congregacao}</p>
                </div>
                {zap ? (
                  <a
                    href={zap}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Dar parabéns a ${a.nome} pelo WhatsApp`}
                    title="Dar parabéns pelo WhatsApp"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2 hover:text-jt-success"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden />
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const MESES_CURTOS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function MenuInicial() {
  const queryClient = useQueryClient();
  const { data: acesso } = useAcesso();
  const [nome, setNome] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setNome((data.session?.user?.user_metadata?.["nome"] as string | undefined) ?? "");
    });
  }, []);

  const minhasEscalas = useMinhasEscalas(Boolean(acesso));
  const vePapo = podeVer({ tipo: "modulo", modulo: "papo_reto" }, acesso);
  const veEventos = podeVer({ tipo: "modulo", modulo: "eventos" }, acesso);
  const geraEventos = podeVer({ tipo: "modulo", modulo: "eventos_gerenciar" }, acesso);
  const [conta, setConta] = useState<{ id: string; nome: string; email: string } | null>(null);
  const [erroEvento, setErroEvento] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (!user) return;
      setConta({
        id: user.id,
        nome: (user.user_metadata?.["nome"] as string | undefined) ?? user.email ?? "—",
        email: user.email ?? "",
      });
    });
  }, []);

  const eventos = useQuery({
    queryKey: ["eventos", conta?.id ?? null],
    enabled: veEventos && conta !== null,
    queryFn: () => carregarEventos(conta?.id ?? null),
  });

  const proximosEventos = (eventos.data ?? [])
    .filter((e) => e.data >= hojeISO() && e.status === "aberto")
    .slice(0, 3);

  const reservar = useMutation({
    mutationFn: async (evento: Evento) => {
      if (!conta) throw new Error("sessao");
      const { error } = await supabase.from("evento_inscricoes").insert({
        evento_id: evento.id,
        user_id: conta.id,
        nome: conta.nome,
        email: conta.email,
      });
      if (error) throw error;
      await registrarAuditoria({
        acao: "reservou",
        entidade: "evento",
        entidadeId: evento.id,
        detalhe: evento.titulo,
      });
    },
    onSuccess: async () => {
      setErroEvento("");
      await queryClient.invalidateQueries({ queryKey: ["eventos"] });
    },
    onError: (e) => setErroEvento(mensagemErro(e)),
  });

  const resumo = useQuery({
    queryKey: ["inicio", vePapo],
    queryFn: async () => {
      const { data: sessao } = await supabase.auth.getSession();
      const userId = sessao.session?.user?.id;

      let proximo: { data: string; hora_inicio: string; assunto: string } | null = null;
      let pendentes = 0;
      let total = 0;

      if (vePapo && userId) {
        const { data } = await supabase
          .from("papo_reto_agendamentos")
          .select("data, hora_inicio, assunto, status")
          .eq("user_id", userId)
          .order("data");
        const lista = data ?? [];
        total = lista.length;
        pendentes = lista.filter((a) => a.status === "pendente").length;
        proximo =
          lista.find((a) => a.status === "confirmado" && a.data >= hojeISO()) ??
          lista.find((a) => a.status === "pendente" && a.data >= hojeISO()) ??
          null;
      }

      return { proximo, pendentes, totalAgendamentos: total };
    },
  });

  const cadastro = useSituacaoCadastro();
  const situacao = cadastro.data?.situacao;
  const congregacao = cadastro.data?.congregacao ?? "—";
  const temCadastro = situacao === "basico" || situacao === "completo";
  const etapas = situacao === "completo" ? 2 : situacao === "basico" ? 1 : 0;
  const percentual = Math.round((etapas / 2) * 100);
  // Cadastro em dia (ou ainda carregando): o topo vira uma linha de indicadores.
  const compacto = situacao === undefined || situacao === "completo";

  const d = resumo.data;
  const hoje = hojeISO();
  const minhasReservas = (eventos.data ?? []).filter(
    (e) => e.minhaInscricao !== null && e.data >= hoje && e.status !== "cancelado",
  );
  const reservasPendentes = minhasReservas.filter((e) => e.meuPagamento === "pendente").length;

  const cartaoPapo = (
    <CartaoResumo
      icone={CalendarClock}
      rotulo="Próximo papo reto"
      valor={d?.proximo ? dataParaBR(d.proximo.data) : "—"}
      rodape={
        d?.proximo
          ? `${hora(d.proximo.hora_inicio)} · ${d.proximo.assunto}`
          : vePapo
            ? "nada marcado"
            : "sem acesso ao papo reto"
      }
    />
  );
  const cartaoAgendamentos = (
    <CartaoResumo
      icone={MessageCircle}
      rotulo="Agendamentos"
      valor={String(d?.totalAgendamentos ?? 0)}
      rodape={`${d?.pendentes ?? 0} aguardando resposta`}
    />
  );

  const areas = navegacao.flatMap((grupo) =>
    itensVisiveis(grupo.itens, acesso).filter((i) => i.rota !== "/inicio" && i.rota !== "/"),
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-jt-text">
        {saudacao()}
        {nome ? `, ${nome}` : ""}. Tudo o que você acessa no CRM começa por aqui.
      </p>

      {compacto ? (
        <div
          className={cn(
            "grid gap-4 sm:grid-cols-2",
            veEventos ? "lg:grid-cols-4" : "lg:grid-cols-3",
          )}
        >
          <CartaoResumo
            icone={ClipboardCheck}
            rotulo="Meu cadastro"
            valor={situacao === "completo" ? "Completo ✓" : "—"}
            rodape={
              situacao === "completo" ? (
                <>
                  {congregacao} ·{" "}
                  <Link to="/perfil" className="font-medium text-jt-blue hover:underline">
                    editar
                  </Link>
                </>
              ) : (
                "carregando…"
              )
            }
          />
          {cartaoPapo}
          {cartaoAgendamentos}
          {veEventos ? (
            <CartaoResumo
              icone={Ticket}
              rotulo="Minhas reservas"
              valor={String(minhasReservas.length)}
              rodape={
                reservasPendentes > 0 ? (
                  <Link
                    to="/eventos/painel"
                    className="font-medium text-amber-700 hover:underline dark:text-amber-300"
                  >
                    {reservasPendentes} aguardando aprovação
                  </Link>
                ) : (
                  "eventos com inscrição"
                )
              }
            />
          ) : null}
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_360px]">
          <Bloco>
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-jt-blue/10 text-jt-blue">
                <Sparkles className="h-5 w-5" aria-hidden />
              </div>
              <h2 className="font-display text-base font-semibold text-jt-text">
                Complemento de cadastro
              </h2>
            </div>

            <p className="mt-2.5 max-w-lg text-sm text-jt-muted">
              {!temCadastro
                ? "Você ainda não preencheu o cadastro do ministério. Leva poucos minutos."
                : "Falta a parte complementar do seu cadastro: estudo, trabalho e composição familiar."}
            </p>

            <div className="mt-5">
              <div className="flex items-baseline justify-between text-xs text-jt-muted">
                <span className="num">{etapas} de 2 etapas concluídas</span>
                <span className="num">{percentual}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-jt-panel-2">
                <div
                  className="h-full rounded-full bg-jt-success transition-[width]"
                  style={{ width: `${percentual}%` }}
                />
              </div>

              <Link to="/" className="mt-4 inline-block">
                <PillButton className="h-11 px-6">
                  {!temCadastro ? "Fazer meu cadastro" : "Completar cadastro"}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </PillButton>
              </Link>
            </div>
          </Bloco>

          <div className="space-y-3">
            <CartaoResumo
              icone={ClipboardCheck}
              rotulo="Situação do cadastro"
              valor={temCadastro ? "Básico" : "Pendente"}
              rodape={temCadastro ? `Congregação ${congregacao}` : "Sem cadastro no ministério"}
            />
            {cartaoPapo}
            {cartaoAgendamentos}
          </div>
        </div>
      )}

      <InstalarAppAviso />

      {minhasEscalas.data ? <MinhasEscalasResumo escalas={minhasEscalas.data} /> : null}

      <Aniversariantes />

      {geraEventos && eventos.data ? (
        <AprovacoesEventos eventos={eventos.data} ocultarVazio />
      ) : null}

      {veEventos ? (
        <section>
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-jt-text">Próximos eventos</h2>
            <Link to="/eventos/painel" className="text-xs font-medium text-jt-blue hover:underline">
              Ver todos →
            </Link>
          </div>

          {eventos.isLoading ? (
            <p className="rounded-[20px] border border-jt-line bg-jt-panel px-6 py-10 text-center text-sm text-jt-muted">
              Carregando…
            </p>
          ) : proximosEventos.length === 0 ? (
            <p className="rounded-[20px] border border-jt-line bg-jt-panel px-6 py-10 text-center text-sm text-jt-muted">
              Nenhum evento marcado por enquanto.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {proximosEventos.map((e) => (
                <EventoCard
                  key={e.id}
                  evento={e}
                  ocupado={reservar.isPending}
                  onReservar={(alvo) => reservar.mutate(alvo)}
                />
              ))}
            </div>
          )}
          {erroEvento ? <p className="mt-2 text-xs text-jt-coral">{erroEvento}</p> : null}
        </section>
      ) : null}

      <section>
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-jt-text">Acesso rápido</h2>
          <span className="text-xs text-jt-muted">{areas.length} áreas liberadas para você</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {areas.map((item) => {
            const Icone = item.icone;
            return (
              <Link
                key={item.rota}
                to={item.rota}
                className="flex items-start gap-3 rounded-[20px] border border-jt-line bg-jt-panel p-3.5 transition hover:bg-jt-panel-2"
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-jt-panel-2 text-jt-muted">
                  <Icone className="h-5 w-5" aria-hidden />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-jt-text">{item.rotulo}</p>
                  <p className="mt-0.5 text-xs text-jt-muted">{item.descricao}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
