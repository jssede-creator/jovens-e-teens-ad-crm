import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Download, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton } from "@/components/cadastro/ui";
import { BadgeNivel, PeriodoSeletor } from "@/components/crm/analytics";
import { SelectCampo } from "@/components/crm/campos";
import { AvatarIniciais, PageHeader, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAcesso } from "@/hooks/use-acesso";
import { useAnalytics } from "@/hooks/use-analytics";
import {
  erroAnalytics,
  FONTES,
  NIVEIS,
  ORDEM_NIVEIS,
  PERIODOS,
  type ContagemFonte,
  type Nivel,
  type PerfilPessoa,
  type Periodo,
} from "@/lib/analytics";
import { iniciais } from "@/lib/ebd";
import { exportarCSV, exportarExcel } from "@/lib/exportar";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { usePreferencia, usePreferenciaSet } from "@/lib/preferencias";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/analytics/pessoas/")({
  head: () => ({
    meta: [
      { title: "Engajamento por pessoa — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "A participação de cada membro do ministério." },
      { property: "og:title", content: "Engajamento por pessoa — AD CRM" },
      { property: "og:description", content: "A participação de cada membro do ministério." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AnalyticsPessoas,
});

type Ordem = "nome" | "presencas" | "taxa" | "ultima";
const ORDENS: Ordem[] = ["nome", "presencas", "taxa", "ultima"];
const POR_PAGINA = 50;

/** "3 de 4" para EBD, eventos e ensaios; Papo reto só conta conversas. */
function contagem(c: ContagemFonte, soPresencas = false): string {
  if (c.oportunidades === 0) return "—";
  return soPresencas ? String(c.presencas) : `${c.presencas} de ${c.oportunidades}`;
}

function AnalyticsPessoas() {
  const navigate = useNavigate();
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

  const [busca, setBusca] = useState("");
  const [niveis, setNiveis] = usePreferenciaSet<Nivel>("analytics-pessoas", "niveis", ORDEM_NIVEIS);
  const [congregacao, setCongregacao] = usePreferencia<string>(
    "analytics-pessoas",
    "congregacao",
    "",
  );
  const [ordem, setOrdem] = usePreferencia<Ordem>("analytics-pessoas", "ordem", "nome", ORDENS);
  const [direcao, setDirecao] = usePreferencia<"asc" | "desc">(
    "analytics-pessoas",
    "direcao",
    "asc",
    ["asc", "desc"],
  );
  const [limite, setLimite] = useState(POR_PAGINA);

  const todos = useMemo(() => consulta.data?.perfis ?? [], [consulta.data]);
  const congregacoes = useMemo(
    () =>
      [...new Set(todos.map((p) => p.membro.congregacao))].sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
      ),
    [todos],
  );

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const filtrada = todos.filter(
      (p) =>
        (niveis.size === 0 || niveis.has(p.nivel)) &&
        (!congregacao || p.membro.congregacao === congregacao) &&
        (!termo || p.membro.nome.toLowerCase().includes(termo)),
    );
    const valor = (p: PerfilPessoa): string | number => {
      if (ordem === "presencas") return p.presencas;
      if (ordem === "taxa") return p.taxa ?? -1;
      if (ordem === "ultima") return p.ultima ?? "";
      return p.membro.nome;
    };
    return filtrada.sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const r =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb), "pt-BR");
      return direcao === "asc" ? r : -r;
    });
  }, [todos, busca, niveis, congregacao, ordem, direcao]);

  const ordenarPor = (chave: Ordem) => {
    if (ordem === chave) setDirecao(direcao === "asc" ? "desc" : "asc");
    else {
      setOrdem(chave);
      setDirecao(chave === "nome" ? "asc" : "desc");
    }
  };

  const exportar = (formato: "csv" | "excel") => {
    const cabecalho = [
      "Nome",
      "Congregação",
      "Nível",
      "EBD (presenças)",
      "EBD (chamadas)",
      "Eventos (presenças)",
      "Eventos (inscrições)",
      "Ensaios (presenças)",
      "Ensaios (inscrições)",
      "Papo reto (conversas)",
      "Atividades fixas (presenças)",
      "Atividades fixas (chamadas)",
      "Presenças",
      "Comparecimento (%)",
      "Última presença",
    ];
    const linhas = lista.map((p) => [
      p.membro.nome,
      p.membro.congregacao,
      NIVEIS[p.nivel].rotulo,
      p.porFonte.ebd.presencas,
      p.porFonte.ebd.oportunidades,
      p.porFonte.evento.presencas,
      p.porFonte.evento.oportunidades,
      p.porFonte.ensaio.presencas,
      p.porFonte.ensaio.oportunidades,
      p.porFonte.papo.presencas,
      p.porFonte.atividade.presencas,
      p.porFonte.atividade.oportunidades,
      p.presencas,
      p.taxa ?? "",
      p.ultima ? dataParaBR(p.ultima) : "",
    ]);
    const nome = `analytics-pessoas-${meses}-meses`;
    if (formato === "csv") exportarCSV(nome, cabecalho, linhas);
    else exportarExcel(nome, cabecalho, linhas);
  };

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Engajamento por pessoa" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Engajamento por pessoa" />
        <SemPermissao mensagem="Sua conta não tem a permissão “Ver acompanhamento”. Peça a um administrador em Configurações › Usuários." />
      </>
    );
  }

  const Cabecalho = ({
    chave,
    rotulo,
    direita,
  }: {
    chave: Ordem;
    rotulo: string;
    direita?: boolean;
  }) => (
    <th className={cn("px-3 py-3 font-medium", direita && "text-right")}>
      <button
        type="button"
        onClick={() => ordenarPor(chave)}
        className={cn(
          "inline-flex items-center gap-1 hover:text-jt-text",
          ordem === chave && "text-jt-text",
        )}
      >
        {rotulo}
        {ordem === chave ? (
          direcao === "asc" ? (
            <ArrowUp className="h-3 w-3" aria-hidden />
          ) : (
            <ArrowDown className="h-3 w-3" aria-hidden />
          )
        ) : null}
      </button>
    </th>
  );

  return (
    <>
      <PageHeader
        titulo="Engajamento por pessoa"
        contagem={
          <span className="num rounded-full border border-jt-line px-2.5 py-0.5 text-xs text-jt-muted">
            {lista.length} de {todos.length}
          </span>
        }
        descricao="A participação de cada membro no período. Toque em uma pessoa para ver a linha do tempo."
        acoes={
          <>
            <PeriodoSeletor valor={meses} onChange={(p) => setPeriodo(String(p) as `${Periodo}`)} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <PillButton variante="outline" className="h-9 rounded-full px-4 text-[13px]">
                  <Download className="h-4 w-4" aria-hidden /> Exportar
                </PillButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="border-jt-line bg-jt-panel">
                <DropdownMenuItem onClick={() => exportar("excel")}>
                  Planilha Excel
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => exportar("csv")}>Arquivo CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {consulta.error ? (
        <p className="mb-4 rounded-xl border border-jt-line bg-jt-panel p-4 text-sm text-jt-coral">
          {erroAnalytics(consulta.error) ?? mensagemErro(consulta.error)}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-jt-line bg-jt-panel">
        <div className="flex flex-wrap items-center gap-2 border-b border-jt-line p-3">
          <div className="relative w-full max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-jt-muted"
              aria-hidden
            />
            <input
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setLimite(POR_PAGINA);
              }}
              placeholder="Buscar pelo nome…"
              aria-label="Buscar pessoa pelo nome"
              className="h-9 w-full rounded-full border border-jt-line bg-jt-panel-2 pl-8 pr-3 text-sm text-jt-text placeholder:text-jt-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold"
            />
          </div>
          <div className="w-52">
            <SelectCampo
              className="h-9 rounded-full"
              opcoes={[
                { valor: "", rotulo: "Todas as congregações" },
                ...congregacoes.map((c) => ({ valor: c, rotulo: c })),
              ]}
              valor={congregacao}
              onValueChange={(v) => {
                setCongregacao(v);
                setLimite(POR_PAGINA);
              }}
            />
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por nível">
            {ORDEM_NIVEIS.map((n) => {
              const ativo = niveis.has(n);
              const total = todos.filter((p) => p.nivel === n).length;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={ativo}
                  title={NIVEIS[n].descricao}
                  onClick={() => {
                    setLimite(POR_PAGINA);
                    setNiveis((atual) => {
                      const proximo = new Set(atual);
                      if (proximo.has(n)) proximo.delete(n);
                      else proximo.add(n);
                      return proximo;
                    });
                  }}
                  className={cn(
                    "min-h-8 rounded-full border px-3 text-xs font-medium transition",
                    ativo
                      ? "border-jt-blue bg-jt-blue text-white"
                      : "border-jt-line text-jt-muted hover:text-jt-text",
                  )}
                >
                  {NIVEIS[n].rotulo} <span className="num opacity-70">{total}</span>
                </button>
              );
            })}
          </div>
        </div>

        {consulta.isLoading ? (
          <VazioBloco>Carregando…</VazioBloco>
        ) : lista.length === 0 ? (
          <VazioBloco>Ninguém corresponde aos filtros.</VazioBloco>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-jt-line text-left text-xs text-jt-muted">
                  <th className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => ordenarPor("nome")}
                      className={cn(
                        "inline-flex items-center gap-1 hover:text-jt-text",
                        ordem === "nome" && "text-jt-text",
                      )}
                    >
                      Pessoa
                      {ordem === "nome" ? (
                        direcao === "asc" ? (
                          <ArrowUp className="h-3 w-3" aria-hidden />
                        ) : (
                          <ArrowDown className="h-3 w-3" aria-hidden />
                        )
                      ) : null}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-medium">{FONTES.ebd.rotulo}</th>
                  <th className="px-3 py-3 text-right font-medium">{FONTES.evento.rotulo}</th>
                  <th className="px-3 py-3 text-right font-medium">{FONTES.ensaio.rotulo}</th>
                  <th className="px-3 py-3 text-right font-medium">{FONTES.papo.rotulo}</th>
                  <th className="px-3 py-3 text-right font-medium">{FONTES.atividade.rotulo}</th>
                  <Cabecalho chave="taxa" rotulo="Comparecimento" />
                  <Cabecalho chave="ultima" rotulo="Última presença" />
                  <th className="px-4 py-3 font-medium">Nível</th>
                </tr>
              </thead>
              <tbody>
                {lista.slice(0, limite).map((p) => (
                  <tr
                    key={p.membro.id}
                    onClick={() =>
                      navigate({
                        to: "/analytics/pessoas/$cadastroId",
                        params: { cadastroId: p.membro.id },
                      })
                    }
                    className="cursor-pointer border-b border-jt-line last:border-0 hover:bg-jt-panel-2"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <AvatarIniciais texto={iniciais(p.membro.nome)} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-jt-text">{p.membro.nome}</p>
                          <p className="truncate text-xs text-jt-muted">{p.membro.congregacao}</p>
                        </div>
                      </div>
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-right text-jt-muted">
                      {contagem(p.porFonte.ebd)}
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-right text-jt-muted">
                      {contagem(p.porFonte.evento)}
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-right text-jt-muted">
                      {contagem(p.porFonte.ensaio)}
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-right text-jt-muted">
                      {contagem(p.porFonte.papo, true)}
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-right text-jt-muted">
                      {contagem(p.porFonte.atividade)}
                    </td>
                    <td className="px-3 py-2.5">
                      {p.taxa == null ? (
                        <span className="text-xs text-jt-muted">—</span>
                      ) : (
                        <div className="flex min-w-28 items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-jt-panel-2">
                            <div
                              className="h-full rounded-full bg-jt-gold"
                              style={{ width: `${Math.max(p.taxa, 2)}%` }}
                            />
                          </div>
                          <span className="num w-9 text-right text-xs text-jt-text">{p.taxa}%</span>
                        </div>
                      )}
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-xs text-jt-muted">
                      {p.ultima ? dataParaBR(p.ultima) : "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <BadgeNivel nivel={p.nivel} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lista.length > limite ? (
              <div className="border-t border-jt-line p-3 text-center">
                <button
                  type="button"
                  onClick={() => setLimite((l) => l + POR_PAGINA)}
                  className="text-xs font-medium text-jt-gold hover:underline"
                >
                  Mostrar mais {Math.min(POR_PAGINA, lista.length - limite)} de{" "}
                  {lista.length - limite} restantes
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
