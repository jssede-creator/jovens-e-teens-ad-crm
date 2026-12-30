import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BellRing, Clock, MapPin, Plus, Repeat, Users } from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton } from "@/components/cadastro/ui";
import { AtividadeDialog } from "@/components/crm/atividade-form";
import { SelectCampo } from "@/components/crm/campos";
import { PageHeader, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { Badge } from "@/components/ui/badge";
import { useAcesso } from "@/hooks/use-acesso";
import { useAlertas } from "@/lib/alertas";
import {
  atividadesAusentes,
  AVISO_MIGRACAO_ATIVIDADES,
  carregarAtividades,
  CHAVE_ATIVIDADES,
  DIAS_SEMANA,
  horarioDe,
  type AtividadeCompleta,
} from "@/lib/atividades";
import { mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { usePreferencia } from "@/lib/preferencias";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/atividades/lista/")({
  head: () => ({
    meta: [
      { title: "Atividades fixas — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Oração, ensaios e encontros fixos de cada congregação." },
      { property: "og:title", content: "Atividades fixas — AD CRM" },
      {
        property: "og:description",
        content: "Oração, ensaios e encontros fixos de cada congregação.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AtividadesLista,
});

function AtividadesLista() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const temModulo = podeVer({ tipo: "modulo", modulo: "atividades" }, acesso);
  const podeGerenciar = podeVer({ tipo: "modulo", modulo: "atividades_gerenciar" }, acesso);

  // Responsáveis veem as próprias atividades mesmo sem a permissão: o banco filtra.
  const consulta = useQuery({
    queryKey: CHAVE_ATIVIDADES,
    enabled: !carregandoAcesso,
    queryFn: carregarAtividades,
  });
  const alertas = useAlertas(!carregandoAcesso);

  const [congregacao, setCongregacao] = usePreferencia<string>("atividades", "congregacao", "");
  const [tipo, setTipo] = usePreferencia<string>("atividades", "tipo", "");
  const [mostrarPausadas, setMostrarPausadas] = usePreferencia("atividades", "pausadas", false);
  const [criando, setCriando] = useState(false);

  const alertasPorAtividade = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const a of alertas.data?.alertas ?? []) {
      if (a.status === "aberto" && a.origem === "atividade") {
        mapa.set(a.referencia_id, (mapa.get(a.referencia_id) ?? 0) + 1);
      }
    }
    return mapa;
  }, [alertas.data]);

  const todas = useMemo(() => consulta.data?.atividades ?? [], [consulta.data]);
  const filtradas = todas.filter(
    (a) =>
      (mostrarPausadas || a.ativa) &&
      (!congregacao || a.congregacao_id === congregacao) &&
      (!tipo || a.tipo_id === tipo),
  );
  const diaHoje = new Date().getDay();
  const deHoje = filtradas.filter((a) => a.ativa && a.dia_semana === diaHoje);

  if (carregandoAcesso || consulta.isLoading) {
    return (
      <>
        <PageHeader titulo="Atividades fixas" />
        <Carregando />
      </>
    );
  }

  if (consulta.error && atividadesAusentes(consulta.error)) {
    return (
      <>
        <PageHeader titulo="Atividades fixas" />
        <p className="rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-muted">
          {AVISO_MIGRACAO_ATIVIDADES}
        </p>
      </>
    );
  }

  if (!temModulo && todas.length === 0) {
    return (
      <>
        <PageHeader titulo="Atividades fixas" />
        <SemPermissao mensagem="Sua conta não tem a permissão “Ver atividades fixas” e não é responsável por nenhuma atividade." />
      </>
    );
  }

  return (
    <>
      <PageHeader
        titulo="Atividades fixas"
        contagem={
          <Badge variant="outline" className="num border-jt-line font-medium text-jt-muted">
            {filtradas.length} de {todas.length}
          </Badge>
        }
        descricao="Encontros que se repetem toda semana em cada congregação. Os responsáveis fazem a chamada e recebem o alerta quando alguém acumula faltas seguidas."
        acoes={
          podeGerenciar ? (
            <PillButton
              className="h-9 rounded-full px-4 text-[13px]"
              onClick={() => setCriando(true)}
            >
              <Plus className="h-4 w-4" aria-hidden /> Nova atividade
            </PillButton>
          ) : null
        }
      />

      {consulta.error ? (
        <p className="mb-4 rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-coral">
          {mensagemErro(consulta.error)}
        </p>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SelectCampo
          className="w-56"
          opcoes={[
            { valor: "", rotulo: "Todas as congregações" },
            ...(consulta.data?.congregacoes ?? []).map((c) => ({ valor: c.id, rotulo: c.nome })),
          ]}
          valor={congregacao}
          onValueChange={setCongregacao}
        />
        <SelectCampo
          className="w-44"
          opcoes={[
            { valor: "", rotulo: "Todos os tipos" },
            ...(consulta.data?.tipos ?? []).map((t) => ({ valor: t.id, rotulo: t.nome })),
          ]}
          valor={tipo}
          onValueChange={setTipo}
        />
        <label className="ml-1 inline-flex items-center gap-2 text-sm text-jt-muted">
          <input
            type="checkbox"
            checked={mostrarPausadas}
            onChange={(e) => setMostrarPausadas(e.target.checked)}
            className="h-4 w-4 accent-jt-blue"
          />
          Mostrar pausadas
        </label>
      </div>

      {deHoje.length > 0 ? (
        <section className="mb-5">
          <h2 className="mb-2 text-sm font-semibold text-jt-text">
            Hoje, {DIAS_SEMANA[diaHoje]?.toLowerCase()}
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {deHoje.map((a) => (
              <CartaoAtividade
                key={a.id}
                atividade={a}
                alertas={alertasPorAtividade.get(a.id)}
                destaque
              />
            ))}
          </div>
        </section>
      ) : null}

      {filtradas.length === 0 ? (
        <VazioBloco>
          {todas.length === 0
            ? podeGerenciar
              ? "Nenhuma atividade cadastrada. Use “Nova atividade” para criar a primeira, como a oração de terça."
              : "Nenhuma atividade cadastrada ainda."
            : "Nenhuma atividade com esses filtros."}
        </VazioBloco>
      ) : (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-jt-text">Toda a semana</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtradas.map((a) => (
              <CartaoAtividade key={a.id} atividade={a} alertas={alertasPorAtividade.get(a.id)} />
            ))}
          </div>
        </section>
      )}

      {consulta.data ? (
        <AtividadeDialog
          aberto={criando}
          onFechar={() => setCriando(false)}
          editando={null}
          tipos={consulta.data.tipos}
          congregacoes={consulta.data.congregacoes}
        />
      ) : null}
    </>
  );
}

function CartaoAtividade({
  atividade: a,
  alertas,
  destaque = false,
}: {
  atividade: AtividadeCompleta;
  alertas: number | undefined;
  destaque?: boolean;
}) {
  return (
    <Link
      to="/atividades/lista/$atividadeId"
      params={{ atividadeId: a.id }}
      className={cn(
        "group block rounded-[20px] border bg-jt-panel p-4 transition hover:border-jt-gold",
        destaque ? "border-jt-blue" : "border-jt-line",
        !a.ativa && "opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-jt-text group-hover:text-jt-gold">{a.nome}</p>
          <p className="truncate text-xs text-jt-muted">
            {a.tipo} · {a.congregacao}
          </p>
        </div>
        {alertas ? (
          <Badge className="shrink-0 border-transparent bg-red-50 font-normal text-red-700 dark:bg-red-950/50 dark:text-red-300">
            <BellRing className="mr-1 h-3 w-3" aria-hidden />
            {alertas} {alertas === 1 ? "alerta" : "alertas"}
          </Badge>
        ) : !a.ativa ? (
          <Badge className="shrink-0 border-transparent bg-jt-panel-2 font-normal text-jt-muted">
            Pausada
          </Badge>
        ) : null}
      </div>
      <div className="num mt-3 space-y-1 text-xs text-jt-muted">
        <p className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" aria-hidden /> {horarioDe(a)}
        </p>
        {a.local ? (
          <p className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" aria-hidden /> {a.local}
          </p>
        ) : null}
        <p className="flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5" aria-hidden />
          {a.integrantes.length} integrante{a.integrantes.length === 1 ? "" : "s"}
          {a.responsaveis.length
            ? `, responsável: ${a.responsaveis.map((r) => r.nome.split(" ")[0]).join(", ")}`
            : ", sem responsável"}
        </p>
        <p className="flex items-center gap-1.5">
          <Repeat className="h-3.5 w-3.5" aria-hidden /> Alerta após {a.limite} faltas seguidas
        </p>
      </div>
    </Link>
  );
}
