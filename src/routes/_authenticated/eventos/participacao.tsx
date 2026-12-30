import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, CalendarCheck, Download, Percent, UserCheck, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { PillButton } from "@/components/cadastro/ui";
import { Bloco, PageHeader, StatCard, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import {
  carregarEventos,
  carregarInscricoes,
  eventoTerminou,
  PAGAMENTO,
  podeAprovar,
  podeFazerCheckin,
  situacaoPresenca,
  SITUACAO_PRESENCA,
  taxaFormatada,
  type Evento,
  type Inscricao,
} from "@/lib/eventos";
import { exportarCSV, exportarExcel } from "@/lib/exportar";
import { dataHoraBR, dataParaBR, hora } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/eventos/participacao")({
  head: () => ({
    meta: [
      { title: "Participação — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Quem se inscreveu e quem realmente foi a cada evento." },
      { property: "og:title", content: "Participação — AD CRM" },
      {
        property: "og:description",
        content: "Quem se inscreveu e quem realmente foi a cada evento.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Participacao,
});

type Resumo = {
  evento: Evento;
  total: number;
  reservas: number;
  naHora: number;
  presentes: number;
  ausentes: number;
  aguardando: number;
  comparecimento: number | null;
  arrecadado: number;
};

function resumir(evento: Evento, inscricoes: Inscricao[], agora: Date): Resumo {
  const validas = inscricoes.filter((i) => i.status === "confirmada");
  const situacoes = validas.map((i) => situacaoPresenca(i, evento, agora));
  const presentes = situacoes.filter((s) => s === "presente").length;
  const ausentes = situacoes.filter((s) => s === "ausente").length;
  const confirmadosPagos = validas.filter((i) => i.pagamento === "confirmado").length;
  return {
    evento,
    total: validas.length,
    reservas: validas.filter((i) => i.origem === "reserva").length,
    naHora: validas.filter((i) => i.origem === "na_hora").length,
    presentes,
    ausentes,
    aguardando: situacoes.filter((s) => s === "aguardando").length,
    comparecimento:
      presentes + ausentes > 0 ? Math.round((presentes / (presentes + ausentes)) * 100) : null,
    arrecadado: (evento.taxa ?? 0) * confirmadosPagos,
  };
}

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function Participacao() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "eventos" }, acesso);
  const gerencia = podeVer({ tipo: "modulo", modulo: "eventos_gerenciar" }, acesso);
  const [userId, setUserId] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user?.id ?? null));
  }, []);

  const eventosConsulta = useQuery({
    queryKey: ["eventos", userId],
    enabled: pode && userId !== null,
    queryFn: () => carregarEventos(userId),
  });

  // Eventos que esta conta acompanha: liderança vê todos; aprovador e
  // responsável pelo check-in veem os seus. Cancelados ficam de fora.
  const eventos = useMemo(() => {
    const conta = { userId, isAdmin: acesso?.isAdmin ?? false, gerenciaEventos: gerencia };
    return (eventosConsulta.data ?? [])
      .filter((e) => e.status !== "cancelado")
      .filter((e) => gerencia || podeAprovar(e, conta) || podeFazerCheckin(e, conta))
      .sort((a, b) => b.data.localeCompare(a.data));
  }, [eventosConsulta.data, userId, acesso?.isAdmin, gerencia]);

  const ids = eventos.map((e) => e.id);
  const inscricoesConsulta = useQuery({
    queryKey: ["participacao-inscricoes", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const listas = await Promise.all(ids.map((id) => carregarInscricoes(id)));
      return new Map(ids.map((id, k) => [id, listas[k] ?? []]));
    },
  });

  const resumos = useMemo(() => {
    const agora = new Date();
    const porEvento = inscricoesConsulta.data ?? new Map<string, Inscricao[]>();
    return eventos.map((e) => resumir(e, porEvento.get(e.id) ?? [], agora));
  }, [eventos, inscricoesConsulta.data]);

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Participação" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Participação" />
        <SemPermissao mensagem="Sua conta não tem acesso aos eventos do ministério." />
      </>
    );
  }

  const carregando = eventosConsulta.isLoading || inscricoesConsulta.isLoading;
  const resumoSelecionado = resumos.find((r) => r.evento.id === selecionado) ?? null;

  if (resumoSelecionado) {
    return (
      <DetalheEvento
        resumo={resumoSelecionado}
        inscricoes={inscricoesConsulta.data?.get(resumoSelecionado.evento.id) ?? []}
        onVoltar={() => setSelecionado(null)}
      />
    );
  }

  // Indicadores gerais: só eventos que já terminaram contam no comparecimento.
  const realizados = resumos.filter((r) => eventoTerminou(r.evento));
  const presentesTotal = realizados.reduce((s, r) => s + r.presentes, 0);
  const ausentesTotal = realizados.reduce((s, r) => s + r.ausentes, 0);
  const naHoraTotal = realizados.reduce((s, r) => s + r.naHora, 0);
  const comparecimentoGeral =
    presentesTotal + ausentesTotal > 0
      ? Math.round((presentesTotal / (presentesTotal + ausentesTotal)) * 100)
      : null;

  return (
    <>
      <PageHeader
        titulo="Participação"
        descricao="Quem se inscreveu e quem realmente foi. Sem check-in até o fim do evento conta como ausência."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icone={CalendarCheck}
          rotulo="Eventos realizados"
          valor={carregando ? "—" : String(realizados.length)}
          rodape={carregando ? " " : `${resumos.length - realizados.length} ainda por acontecer`}
        />
        <StatCard
          icone={UserCheck}
          rotulo="Presenças confirmadas"
          valor={carregando ? "—" : String(presentesTotal)}
          rodape={carregando ? " " : `${ausentesTotal} ausência(s) nos eventos realizados`}
        />
        <StatCard
          icone={Percent}
          rotulo="Comparecimento médio"
          valor={carregando || comparecimentoGeral == null ? "—" : `${comparecimentoGeral}%`}
          rodape="Presentes sobre o total esperado"
        />
        <StatCard
          icone={UserPlus}
          rotulo="Entradas sem inscrição"
          valor={carregando ? "—" : String(naHoraTotal)}
          rodape="Exceções registradas no check-in"
        />
      </div>

      <Bloco
        className="mt-4 overflow-hidden"
        titulo="Eventos"
        descricao="Toque em um evento para ver a lista de presença"
      >
        {carregando ? (
          <VazioBloco>Carregando…</VazioBloco>
        ) : resumos.length === 0 ? (
          <VazioBloco>
            Nenhum evento para acompanhar. A participação aparece aqui para a liderança, o aprovador
            e o responsável pelo check-in de cada evento.
          </VazioBloco>
        ) : (
          <div className="-mx-5 -mb-5 overflow-x-auto border-t border-jt-line">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-jt-line text-left text-xs text-jt-muted">
                  <th className="px-5 py-3 font-medium">Evento</th>
                  <th className="px-3 py-3 text-right font-medium">Inscritos</th>
                  <th className="px-3 py-3 text-right font-medium">Sem inscrição</th>
                  <th className="px-3 py-3 text-right font-medium">Presentes</th>
                  <th className="px-3 py-3 text-right font-medium">Ausentes</th>
                  <th className="min-w-40 px-5 py-3 font-medium">Comparecimento</th>
                </tr>
              </thead>
              <tbody>
                {resumos.map((r) => (
                  <tr
                    key={r.evento.id}
                    onClick={() => setSelecionado(r.evento.id)}
                    className="cursor-pointer border-b border-jt-line last:border-0 hover:bg-jt-panel-2"
                  >
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => setSelecionado(r.evento.id)}
                        className="text-left font-medium text-jt-text hover:text-jt-gold"
                      >
                        {r.evento.titulo}
                      </button>
                      <p className="num text-xs text-jt-muted">
                        {dataParaBR(r.evento.data)} · {r.evento.categoria} · {r.evento.congregacao}
                      </p>
                    </td>
                    <td className="num px-3 py-3 text-right text-jt-text">{r.reservas}</td>
                    <td className="num px-3 py-3 text-right text-jt-muted">{r.naHora || "—"}</td>
                    <td className="num px-3 py-3 text-right text-jt-text">{r.presentes}</td>
                    <td className="num px-3 py-3 text-right text-jt-muted">
                      {eventoTerminou(r.evento) ? r.ausentes : "—"}
                    </td>
                    <td className="px-5 py-3">
                      {eventoTerminou(r.evento) && r.comparecimento != null ? (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-jt-panel-2">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                r.comparecimento >= 75
                                  ? "bg-jt-success"
                                  : r.comparecimento > 40
                                    ? "bg-jt-gold"
                                    : "bg-jt-coral",
                              )}
                              style={{ width: `${Math.max(r.comparecimento, 2)}%` }}
                            />
                          </div>
                          <span className="num w-10 text-right text-xs text-jt-text">
                            {r.comparecimento}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-jt-muted">
                          {eventoTerminou(r.evento) ? "Sem inscritos" : "Ainda não aconteceu"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>
    </>
  );
}

function DetalheEvento({
  resumo,
  inscricoes,
  onVoltar,
}: {
  resumo: Resumo;
  inscricoes: Inscricao[];
  onVoltar: () => void;
}) {
  const { evento } = resumo;
  const pago = evento.taxa != null && evento.taxa > 0;
  const agora = new Date();
  const linhas = inscricoes
    .filter((i) => i.status === "confirmada")
    .map((i) => ({ i, situacao: situacaoPresenca(i, evento, agora) }))
    .sort((a, b) => a.i.nome.localeCompare(b.i.nome, "pt-BR"));
  const excecoes = linhas.filter((l) => l.i.origem === "na_hora");

  const exportar = (formato: "csv" | "excel") => {
    const cabecalho = [
      "Nome",
      "E-mail",
      "Origem",
      "Motivo da exceção",
      "Pagamento",
      "Presença",
      "Check-in em",
      "Marcado por",
      "Código",
    ];
    const dados = linhas.map(({ i, situacao }) => [
      i.nome,
      i.email,
      i.origem === "na_hora" ? "Sem inscrição" : "Inscrição",
      i.excecao_motivo ?? "",
      PAGAMENTO[i.pagamento].rotulo,
      SITUACAO_PRESENCA[situacao].rotulo,
      i.presenca_em ? dataHoraBR(i.presenca_em) : "",
      i.presenca_por_nome ?? "",
      i.codigo ?? "",
    ]);
    const nome = `participacao-${evento.titulo}-${evento.data}`
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-");
    if (formato === "csv") exportarCSV(nome, cabecalho, dados);
    else exportarExcel(nome, cabecalho, dados);
  };

  return (
    <>
      <button
        type="button"
        onClick={onVoltar}
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-jt-muted hover:text-jt-text"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Todos os eventos
      </button>
      <PageHeader
        titulo={evento.titulo}
        descricao={`${dataParaBR(evento.data)} · ${hora(evento.hora_inicio)}–${hora(evento.hora_fim)} · ${evento.congregacao} · ${taxaFormatada(evento.taxa)}`}
        acoes={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <PillButton variante="outline" className="h-9 rounded-full px-4 text-[13px]">
                <Download className="h-4 w-4" aria-hidden /> Exportar
              </PillButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="border-jt-line bg-jt-panel">
              <DropdownMenuItem onClick={() => exportar("excel")}>Planilha Excel</DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportar("csv")}>Arquivo CSV</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <div className={cn("grid gap-4 sm:grid-cols-2", pago ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
        <StatCard
          icone={UserCheck}
          rotulo="Presentes"
          valor={String(resumo.presentes)}
          rodape={
            resumo.comparecimento != null
              ? `${resumo.comparecimento}% de comparecimento`
              : "Nenhuma presença registrada"
          }
        />
        <StatCard
          icone={CalendarCheck}
          rotulo={eventoTerminou(evento) ? "Ausentes" : "Ainda não chegaram"}
          valor={String(eventoTerminou(evento) ? resumo.ausentes : resumo.aguardando)}
          rodape={`${resumo.reservas} inscrição(ões) feitas antes do evento`}
        />
        <StatCard
          icone={UserPlus}
          rotulo="Entradas sem inscrição"
          valor={String(resumo.naHora)}
          rodape="Exceções registradas no check-in"
        />
        {pago ? (
          <StatCard
            icone={Percent}
            rotulo="Arrecadado"
            valor={moeda(resumo.arrecadado)}
            rodape="PIX aprovados pelo aprovador"
          />
        ) : null}
      </div>

      {excecoes.length > 0 ? (
        <Bloco className="mt-4" titulo="Exceções" descricao="Quem entrou sem inscrição e por quê">
          <ul className="divide-y divide-jt-line">
            {excecoes.map(({ i }) => (
              <li
                key={i.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-jt-text">{i.nome}</p>
                  <p className="text-xs text-jt-muted">
                    {i.excecao_motivo ?? "Sem motivo informado"}
                  </p>
                </div>
                <p className="num text-xs text-jt-muted">
                  {i.presenca_por_nome ? `Registrado por ${i.presenca_por_nome}` : ""}
                  {i.presenca_em ? ` · ${dataHoraBR(i.presenca_em)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </Bloco>
      ) : null}

      <Bloco className="mt-4 overflow-hidden" titulo="Lista de presença">
        {linhas.length === 0 ? (
          <VazioBloco>Ninguém inscrito neste evento.</VazioBloco>
        ) : (
          <div className="-mx-5 -mb-5 overflow-x-auto border-t border-jt-line">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-jt-line text-left text-xs text-jt-muted">
                  <th className="px-5 py-3 font-medium">Pessoa</th>
                  <th className="px-3 py-3 font-medium">Origem</th>
                  {pago ? <th className="px-3 py-3 font-medium">Pagamento</th> : null}
                  <th className="px-3 py-3 font-medium">Presença</th>
                  <th className="px-5 py-3 font-medium">Check-in</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(({ i, situacao }) => (
                  <tr key={i.id} className="border-b border-jt-line last:border-0">
                    <td className="px-5 py-3">
                      <p className="font-medium text-jt-text">{i.nome}</p>
                      <p className="text-xs text-jt-muted">{i.email || "sem e-mail"}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-jt-muted">
                      {i.origem === "na_hora" ? "Sem inscrição" : "Inscrição"}
                    </td>
                    {pago ? (
                      <td className="px-3 py-3">
                        <Badge
                          className={cn(
                            "border-transparent font-normal",
                            PAGAMENTO[i.pagamento].classe,
                          )}
                        >
                          {PAGAMENTO[i.pagamento].rotulo}
                        </Badge>
                      </td>
                    ) : null}
                    <td className="px-3 py-3">
                      <Badge
                        className={cn(
                          "border-transparent font-normal",
                          SITUACAO_PRESENCA[situacao].classe,
                        )}
                      >
                        {SITUACAO_PRESENCA[situacao].rotulo}
                      </Badge>
                    </td>
                    <td className="num whitespace-nowrap px-5 py-3 text-xs text-jt-muted">
                      {i.presenca_em ? dataHoraBR(i.presenca_em) : "—"}
                      {i.presenca_por_nome ? (
                        <span className="block">por {i.presenca_por_nome}</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>
    </>
  );
}
