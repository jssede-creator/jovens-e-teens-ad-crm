import { Link } from "@tanstack/react-router";
import {
  Bell,
  Cake,
  CalendarCheck,
  CalendarX,
  CheckCheck,
  HandHeart,
  MessageCircle,
  ShoppingBag,
  UserPlus,
} from "lucide-react";
import { useState } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAcesso } from "@/hooks/use-acesso";
import {
  aniversariosVistosHoje,
  marcarAniversariosVistos,
  useAniversariantes,
} from "@/lib/aniversariantes";
import { linkWhatsApp } from "@/lib/analytics";
import { hojeISO } from "@/lib/ebd";
import { useMinhasEscalas, useRecusasEscala } from "@/lib/escalas";
import { pedidosParaOrar, usePedidosVisiveis } from "@/lib/oracao";
import { useReservas } from "@/lib/lojinha";
import { PENDENCIAS, pendenciaVisitante, useVisitantes } from "@/lib/visitantes";
import {
  rotuloAlerta,
  rotuloOrigem,
  useAlertas,
  useMarcarAlertasLidos,
  useResolverAlerta,
} from "@/lib/alertas";
import { dataParaBR } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * Sino do topo: visitantes esperando contato, aniversários de hoje e alertas pastorais de ausência abertos
 * que a conta pode ver. O contador mostra o que ela ainda não viu; abrir o
 * sino marca como visto (os aniversários, uma vez por dia).
 */
const classeNome = "block truncate text-sm font-medium text-jt-text hover:text-jt-gold";

export function SinoAlertas() {
  const { data: acesso } = useAcesso();
  const lideranca = podeVer({ tipo: "modulo", modulo: "analytics" }, acesso);
  // Professores e responsáveis podem não ter módulo nenhum: o banco filtra o que cada um vê.
  const consulta = useAlertas(Boolean(acesso));
  const marcar = useMarcarAlertasLidos();
  const resolver = useResolverAlerta();
  const aniversarios = useAniversariantes(Boolean(acesso));
  const minhasEscalas = useMinhasEscalas(Boolean(acesso));
  const recusas = useRecusasEscala(Boolean(acesso));
  const veOracao =
    podeVer({ tipo: "modulo", modulo: "oracao_intercessao" }, acesso) ||
    podeVer({ tipo: "modulo", modulo: "anotacoes_pastorais" }, acesso);
  const oracao = usePedidosVisiveis(veOracao);
  const veVisitantes = podeVer({ tipo: "modulo", modulo: "visitantes" }, acesso);
  const visitantes = useVisitantes(veVisitantes);
  const veLojinha = podeVer({ tipo: "modulo", modulo: "lojinha_gerenciar" }, acesso);
  const reservasLoja = useReservas(true, veLojinha);
  const minhasReservasLoja = useReservas(false, Boolean(acesso));
  const [aberto, setAberto] = useState(false);
  const [vistosHoje, setVistosHoje] = useState(aniversariosVistosHoje);

  const abertos = (consulta.data?.alertas ?? []).filter((a) => a.status === "aberto");
  const naoLidos = abertos.filter((a) => !consulta.data?.lidos.has(a.id));
  const deHoje = (aniversarios.data ?? []).filter((a) => a.dias === 0);
  // Escalas: ficam no contador até a pessoa responder (ou a liderança substituir).
  const hoje = hojeISO();
  const escalasPendentes = (minhasEscalas.data ?? []).filter(
    (e) => e.status === "pendente" && e.data >= hoje,
  );
  const listaRecusas = recusas.data ?? [];
  // Pedidos de oração: novos (14 dias) em que a conta ainda não marcou "Estou orando".
  const paraOrar = veOracao ? pedidosParaOrar(oracao.data ?? []) : [];
  // Visitantes sem contato há 48h ou sem voltar há 3 semanas: ficam até alguém agir.
  const visitantesAtrasados = veVisitantes
    ? (visitantes.data ?? []).filter((v) => pendenciaVisitante(v) != null)
    : [];
  // Lojinha: reservas novas (equipe) e reservas minhas prontas para retirar.
  const reservasNovas = veLojinha
    ? (reservasLoja.data ?? []).filter((r) => r.status === "pendente")
    : [];
  const prontasParaRetirar = (minhasReservasLoja.data ?? []).filter((r) => r.status === "separada");
  const novos =
    reservasNovas.length +
    prontasParaRetirar.length +
    visitantesAtrasados.length +
    naoLidos.length +
    (vistosHoje ? 0 : deHoje.length) +
    escalasPendentes.length +
    listaRecusas.length +
    paraOrar.length;

  const abrir = (v: boolean) => {
    setAberto(v);
    if (!v) return;
    if (naoLidos.length > 0) marcar.mutate(naoLidos.map((a) => a.id));
    if (deHoje.length > 0 && !vistosHoje) {
      marcarAniversariosVistos();
      setVistosHoje(true);
    }
  };

  return (
    <Popover open={aberto} onOpenChange={abrir}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={
            novos ? `Notificações: ${novos} nova${novos === 1 ? "" : "s"}` : "Notificações"
          }
          className="relative rounded-lg p-2 text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
        >
          <Bell className="h-5 w-5" aria-hidden />
          {novos > 0 ? (
            <span className="num absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-jt-coral px-1 text-[10px] font-semibold leading-none text-white">
              {novos > 9 ? "9+" : novos}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-2rem))] border-jt-line bg-jt-panel p-0 text-jt-text"
      >
        {prontasParaRetirar.length > 0 ? (
          <div className="border-b border-jt-line px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 text-sky-600" aria-hidden />
              {prontasParaRetirar.length === 1
                ? "Sua reserva está pronta para retirar"
                : `${prontasParaRetirar.length} reservas prontas para retirar`}
            </p>
            <p className="mt-0.5 text-xs text-jt-muted">Retire e pague com a equipe da lojinha.</p>
            <Link
              to="/lojinha/catalogo"
              onClick={() => setAberto(false)}
              className="mt-1.5 inline-block text-xs font-medium text-jt-gold hover:underline"
            >
              Ver minhas reservas
            </Link>
          </div>
        ) : null}

        {reservasNovas.length > 0 ? (
          <div className="border-b border-jt-line px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 text-amber-600" aria-hidden />
              {reservasNovas.length === 1
                ? "1 reserva nova na Lojinha"
                : `${reservasNovas.length} reservas novas na Lojinha`}
            </p>
            <p className="mt-0.5 text-xs text-jt-muted">
              Some daqui quando você marca “Separei os itens”.
            </p>
            <Link
              to="/lojinha/vendas"
              onClick={() => setAberto(false)}
              className="mt-1.5 inline-block text-xs font-medium text-jt-gold hover:underline"
            >
              Ver as reservas
            </Link>
          </div>
        ) : null}

        {visitantesAtrasados.length > 0 ? (
          <div className="border-b border-jt-line px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <UserPlus className="h-4 w-4 text-jt-coral" aria-hidden />
              {visitantesAtrasados.length === 1
                ? "1 visitante esperando contato"
                : `${visitantesAtrasados.length} visitantes esperando contato`}
            </p>
            <ul className="mt-1.5 space-y-1">
              {visitantesAtrasados.slice(0, 3).map((v) => (
                <li key={v.id} className="text-xs">
                  <span className="font-medium text-jt-text">{v.nome}</span>{" "}
                  <span className="text-jt-muted">· {PENDENCIAS[pendenciaVisitante(v)!]}</span>
                </li>
              ))}
            </ul>
            <Link
              to="/visitantes"
              onClick={() => setAberto(false)}
              className="mt-1.5 inline-block text-xs font-medium text-jt-gold hover:underline"
            >
              Ver os visitantes
            </Link>
          </div>
        ) : null}

        {paraOrar.length > 0 ? (
          <div className="border-b border-jt-line px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <HandHeart className="h-4 w-4 text-jt-gold" aria-hidden />
              {paraOrar.length === 1
                ? "1 pedido de oração novo"
                : `${paraOrar.length} pedidos de oração novos`}
            </p>
            <p className="mt-0.5 text-xs text-jt-muted">
              Some daqui quando você marca “Estou orando”.
            </p>
            <Link
              to="/oracao/interceder"
              onClick={() => setAberto(false)}
              className="mt-1.5 inline-block text-xs font-medium text-jt-gold hover:underline"
            >
              Ver os pedidos
            </Link>
          </div>
        ) : null}

        {escalasPendentes.length > 0 ? (
          <div className="border-b border-jt-line px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <CalendarCheck className="h-4 w-4 text-amber-600" aria-hidden />
              Escalas para responder
            </p>
            <ul className="mt-1 space-y-1">
              {escalasPendentes.slice(0, 5).map((e) => (
                <li key={e.id} className="text-xs text-jt-muted">
                  <span className="font-medium text-jt-text">{e.funcao}</span> · {e.atividade},{" "}
                  <span className="num">{dataParaBR(e.data)}</span>
                </li>
              ))}
            </ul>
            <Link
              to="/perfil/escalas"
              onClick={() => setAberto(false)}
              className="mt-1.5 inline-block text-xs font-medium text-jt-gold hover:underline"
            >
              Confirmar ou avisar que não posso
            </Link>
          </div>
        ) : null}

        {listaRecusas.length > 0 ? (
          <div className="border-b border-jt-line px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <CalendarX className="h-4 w-4 text-jt-coral" aria-hidden />
              Recusas na escala
            </p>
            <ul className="mt-1 space-y-1.5">
              {listaRecusas.slice(0, 5).map((r) => (
                <li key={r.id}>
                  <Link
                    to="/atividades/lista/$atividadeId"
                    params={{ atividadeId: r.atividade_id }}
                    onClick={() => setAberto(false)}
                    className="block text-xs text-jt-muted hover:text-jt-text"
                  >
                    <span className="font-medium text-jt-text">{r.nome}</span> não pode ({r.funcao})
                    · {r.atividade}, <span className="num">{dataParaBR(r.data)}</span>
                    {r.motivo ? <span className="block truncate">“{r.motivo}”</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-jt-muted">
              Some daqui quando a pessoa sai da escala ou volta a confirmar.
            </p>
          </div>
        ) : null}

        {deHoje.length > 0 ? (
          <div className="border-b border-jt-line">
            <p className="flex items-center gap-2 px-4 pt-3 text-sm font-semibold">
              <Cake className="h-4 w-4 text-jt-gold" aria-hidden />
              Aniversário hoje
            </p>
            <ul className="max-h-48 overflow-y-auto px-4 pb-2 pt-1">
              {deHoje.map((a) => {
                const zap = linkWhatsApp(a.telefone);
                return (
                  <li key={a.cadastro_id} className="flex items-center gap-2 py-1.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-jt-text">{a.nome}</p>
                      <p className="num truncate text-xs text-jt-muted">
                        {a.idade} anos · {a.vinculo ?? a.congregacao}
                      </p>
                    </div>
                    {zap ? (
                      <a
                        href={zap}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Dar parabéns a ${a.nome} pelo WhatsApp`}
                        title="Dar parabéns pelo WhatsApp"
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2 hover:text-jt-success"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden />
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="border-b border-jt-line px-4 py-3">
          <p className="text-sm font-semibold">Alertas de ausência</p>
          <p className="text-xs text-jt-muted">
            Quem chegou ao limite de faltas seguidas na EBD ou nas atividades fixas.
          </p>
        </div>

        {consulta.data === null ? (
          <p className="px-4 py-6 text-center text-xs text-jt-muted">
            Os alertas aparecem aqui depois que a migração alerta_ausencia for aplicada.
          </p>
        ) : abertos.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-jt-muted">
            Nenhum alerta aberto. Quando alguém acumular faltas seguidas, ele aparece aqui.
          </p>
        ) : (
          <ul className="max-h-80 divide-y divide-jt-line overflow-y-auto">
            {abertos.slice(0, 15).map((a) => (
              <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                <span
                  className={cn(
                    "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                    consulta.data?.lidos.has(a.id) ? "bg-transparent" : "bg-jt-coral",
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  {lideranca ? (
                    <Link
                      to="/analytics/pessoas/$cadastroId"
                      params={{ cadastroId: a.cadastro_id }}
                      onClick={() => setAberto(false)}
                      className={classeNome}
                    >
                      {a.cadastro_nome}
                    </Link>
                  ) : a.origem === "atividade" ? (
                    <Link
                      to="/atividades/lista/$atividadeId"
                      params={{ atividadeId: a.referencia_id }}
                      onClick={() => setAberto(false)}
                      className={classeNome}
                    >
                      {a.cadastro_nome}
                    </Link>
                  ) : (
                    <Link
                      to="/ebd/classes/$turmaId"
                      params={{ turmaId: a.referencia_id }}
                      onClick={() => setAberto(false)}
                      className={classeNome}
                    >
                      {a.cadastro_nome}
                    </Link>
                  )}
                  <p className="text-xs text-jt-coral">{rotuloAlerta(a)}</p>
                  <p className="num truncate text-xs text-jt-muted">
                    {rotuloOrigem(a)}
                    {a.desde ? `, desde ${dataParaBR(a.desde)}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  title="Marcar como resolvido"
                  aria-label={`Marcar o alerta de ${a.cadastro_nome} como resolvido`}
                  disabled={resolver.isPending}
                  onClick={() => resolver.mutate(a.id)}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2 hover:text-jt-success"
                >
                  <CheckCheck className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}

        {lideranca ? (
          <div className="border-t border-jt-line px-4 py-2.5">
            <Link
              to="/analytics/cuidado"
              onClick={() => setAberto(false)}
              className="text-xs font-medium text-jt-gold hover:underline"
            >
              Abrir o Cuidado pastoral
            </Link>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
