import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useMemo } from "react";

import { BadgeNivel, PeriodoSeletor } from "@/components/crm/analytics";
import { GraficoFontes } from "@/components/crm/grafico-fontes";
import { AvatarFoto, Bloco, PageHeader, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { Badge } from "@/components/ui/badge";
import { useAcesso } from "@/hooks/use-acesso";
import { useAnalytics } from "@/hooks/use-analytics";
import {
  erroAnalytics,
  FONTES,
  ORDEM_FONTES,
  PERIODOS,
  presencasPorMes,
  type Participacao,
  type Periodo,
} from "@/lib/analytics";
import { idadeEm, iniciais } from "@/lib/ebd";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { useFotosMembros } from "@/lib/fotos";
import { podeVer } from "@/lib/nav";
import { usePreferencia } from "@/lib/preferencias";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/analytics/pessoas/$cadastroId")({
  head: () => ({
    meta: [
      { title: "Engajamento da pessoa — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Linha do tempo de participação de um membro." },
      { property: "og:title", content: "Participação da pessoa — AD CRM" },
      { property: "og:description", content: "Linha do tempo de participação de um membro." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PessoaAnalytics,
});

const MESES_LONGOS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** Rótulo do resultado de cada participação, conforme a fonte. */
function resultado(p: Participacao): { texto: string; classe: string } {
  if (p.fonte === "papo") {
    return { texto: "Conversa concluída", classe: "bg-jt-panel-2 text-jt-text" };
  }
  return p.presente
    ? {
        texto: "Presente",
        classe: "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300",
      }
    : {
        texto: p.fonte === "ebd" || p.fonte === "atividade" ? "Falta" : "Ausente",
        classe: "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300",
      };
}

function PessoaAnalytics() {
  const { cadastroId } = useParams({ from: "/_authenticated/analytics/pessoas/$cadastroId" });
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "analytics" }, acesso);
  const podeFotos = podeVer({ tipo: "modulo", modulo: "membros" }, acesso);
  const fotos = useFotosMembros(pode && podeFotos).data;
  const [periodo, setPeriodo] = usePreferencia<`${Periodo}`>(
    "analytics",
    "periodo",
    "6",
    PERIODOS.map(String) as `${Periodo}`[],
  );
  const meses = Number(periodo) as Periodo;
  const consulta = useAnalytics(meses, pode);

  const perfil = consulta.data?.perfis.find((p) => p.membro.id === cadastroId) ?? null;

  const porMes = useMemo(() => {
    const grupos = new Map<string, Participacao[]>();
    for (const p of perfil?.participacoes ?? []) {
      const mes = p.data.slice(0, 7);
      grupos.set(mes, [...(grupos.get(mes) ?? []), p]);
    }
    return [...grupos.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [perfil]);

  const voltar = (
    <Link
      to="/analytics/pessoas"
      className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-jt-muted hover:text-jt-text"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Todas as pessoas
    </Link>
  );

  if (carregandoAcesso || (pode && consulta.isLoading)) {
    return (
      <>
        {voltar}
        <PageHeader titulo="Participação" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Participação" />
        <SemPermissao mensagem="Sua conta não tem a permissão “Ver acompanhamento”. Peça a um administrador em Configurações › Usuários." />
      </>
    );
  }

  if (consulta.error || !perfil || !consulta.data) {
    return (
      <>
        {voltar}
        <PageHeader titulo="Participação" />
        <p className="rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-muted">
          {consulta.error
            ? (erroAnalytics(consulta.error) ?? mensagemErro(consulta.error))
            : "Membro não encontrado. Ele pode ter sido excluído."}
        </p>
      </>
    );
  }

  const { membro } = perfil;
  const idade = idadeEm(membro.data_nascimento);

  return (
    <>
      {voltar}
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <AvatarFoto
          url={fotos?.get(membro.id) ?? null}
          nome={membro.nome}
          iniciais={iniciais(membro.nome)}
          className="h-14 w-14 text-base"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-jt-text">{membro.nome}</h1>
            <BadgeNivel nivel={perfil.nivel} />
          </div>
          <p className="text-sm text-jt-muted">
            {membro.congregacao}
            {idade != null ? ` · ${idade} anos` : ""} · membro desde{" "}
            {dataParaBR(membro.data_cadastro.slice(0, 10))}
          </p>
        </div>
        <PeriodoSeletor valor={meses} onChange={(p) => setPeriodo(String(p) as `${Periodo}`)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-[20px] border border-jt-line bg-jt-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-xs text-jt-muted">Comparecimento</p>
          <p className="num mt-1.5 font-display text-2xl font-bold leading-none text-jt-text">
            {perfil.taxa == null ? "—" : `${perfil.taxa}%`}
          </p>
          <p className="mt-3 border-t border-jt-line pt-3 text-xs text-jt-muted">
            {perfil.ultima
              ? `Última presença em ${dataParaBR(perfil.ultima)}`
              : "Nenhuma presença no período"}
          </p>
        </div>
        {ORDEM_FONTES.map((f) => {
          const c = perfil.porFonte[f];
          return (
            <div
              key={f}
              className="rounded-[20px] border border-jt-line bg-jt-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <p className="flex items-center gap-1.5 text-xs text-jt-muted">
                <span
                  className="h-2.5 w-2.5 rounded-[3px]"
                  style={{ backgroundColor: FONTES[f].cor }}
                  aria-hidden
                />
                {FONTES[f].rotulo}
              </p>
              <p className="num mt-1.5 font-display text-2xl font-bold leading-none text-jt-text">
                {c.presencas}
              </p>
              <p className="mt-3 border-t border-jt-line pt-3 text-xs text-jt-muted">
                {f === "papo"
                  ? `conversa${c.presencas === 1 ? "" : "s"} concluída${c.presencas === 1 ? "" : "s"}`
                  : c.oportunidades
                    ? `presença${c.presencas === 1 ? "" : "s"} em ${c.oportunidades} ${f === "ebd" || f === "atividade" ? "chamada" : "inscrição"}${c.oportunidades === 1 ? "" : f === "ebd" || f === "atividade" ? "s" : "ões"}`
                    : "nenhum registro"}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Bloco
          titulo="Presenças por mês"
          descricao="Por fonte, no período escolhido"
          className="lg:col-span-3"
        >
          {perfil.presencas === 0 ? (
            <VazioBloco>Nenhuma presença no período.</VazioBloco>
          ) : (
            <GraficoFontes
              dados={presencasPorMes(perfil.participacoes, consulta.data.desde)}
              altura={220}
            />
          )}
        </Bloco>

        <Bloco
          titulo="Linha do tempo"
          descricao="Tudo o que foi registrado, do mais recente"
          className="lg:col-span-2"
        >
          {porMes.length === 0 ? (
            <VazioBloco>Nenhum registro no período.</VazioBloco>
          ) : (
            <div className="-mr-2 max-h-[420px] space-y-4 overflow-y-auto pr-2">
              {porMes.map(([mes, itens]) => {
                const [ano, m] = mes.split("-").map(Number);
                return (
                  <section key={mes}>
                    <h3 className="mb-2 text-xs font-medium text-jt-muted">
                      {MESES_LONGOS[m! - 1]} de {ano}
                    </h3>
                    <ol className="space-y-2 border-l border-jt-line pl-4">
                      {itens.map((p, k) => {
                        const r = resultado(p);
                        return (
                          <li key={`${p.data}-${p.fonte}-${k}`} className="relative">
                            <span
                              className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-jt-panel"
                              style={{ backgroundColor: FONTES[p.fonte].cor }}
                              aria-hidden
                            />
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <p className="min-w-0 text-sm text-jt-text">
                                <span className="text-jt-muted">{FONTES[p.fonte].rotulo} · </span>
                                {p.referencia}
                              </p>
                              <Badge className={cn("border-transparent font-normal", r.classe)}>
                                {r.texto}
                              </Badge>
                            </div>
                            <p className="num text-xs text-jt-muted">{dataParaBR(p.data)}</p>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                );
              })}
            </div>
          )}
        </Bloco>
      </div>
    </>
  );
}
