import { createFileRoute } from "@tanstack/react-router";

import { MinhaEscalaCartao } from "@/components/crm/minhas-escalas";
import { PageHeader, VazioBloco } from "@/components/crm/pagina";
import { Carregando } from "@/components/sem-permissao";
import { hojeISO } from "@/lib/ebd";
import { AVISO_MIGRACAO_ESCALAS, useMinhasEscalas } from "@/lib/escalas";

export const Route = createFileRoute("/_authenticated/perfil/escalas")({
  head: () => ({
    meta: [
      { title: "Minhas escalas — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Onde você está escalado: confirme ou avise que não pode." },
      { property: "og:title", content: "Minhas escalas — AD CRM" },
      { property: "og:description", content: "Onde você está escalado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MinhasEscalas,
});

function MinhasEscalas() {
  const consulta = useMinhasEscalas();

  if (consulta.isLoading) {
    return (
      <>
        <PageHeader titulo="Minhas escalas" />
        <Carregando />
      </>
    );
  }
  if (consulta.data === null) {
    return (
      <>
        <PageHeader titulo="Minhas escalas" />
        <VazioBloco>{AVISO_MIGRACAO_ESCALAS}</VazioBloco>
      </>
    );
  }

  const hoje = hojeISO();
  const todas = consulta.data ?? [];
  const proximas = todas.filter((e) => e.data >= hoje);
  const passadas = todas.filter((e) => e.data < hoje).reverse();
  const pendentes = proximas.filter((e) => e.status === "pendente").length;

  return (
    <>
      <PageHeader
        titulo="Minhas escalas"
        descricao={
          pendentes > 0
            ? `${pendentes} escala${pendentes === 1 ? "" : "s"} esperando sua resposta. Confirme ou avise que não pode.`
            : "Onde você está escalado nas atividades do ministério."
        }
      />

      {consulta.error ? (
        <p className="mb-3 text-xs text-jt-coral">Não foi possível carregar as escalas.</p>
      ) : null}

      {proximas.length === 0 ? (
        <VazioBloco>
          Você não está em nenhuma escala nas próximas semanas. Quando for escalado, ela aparece
          aqui, na tela inicial e no sino.
        </VazioBloco>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {proximas.map((e) => (
            <MinhaEscalaCartao key={e.id} escala={e} />
          ))}
        </ul>
      )}

      {passadas.length > 0 ? (
        <section className="mt-6">
          <h2 className="mb-2.5 font-display text-base font-semibold text-jt-text">
            Últimos 30 dias
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {passadas.map((e) => (
              <MinhaEscalaCartao key={e.id} escala={e} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
