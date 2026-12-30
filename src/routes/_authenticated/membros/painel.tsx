import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Cake, ClipboardCheck, Droplets, Users } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AvatarFoto, Bloco, PageHeader, StatCard, VazioBloco } from "@/components/crm/pagina";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import { diasAtras, idadeEm, iniciais, iso } from "@/lib/ebd";
import { dataParaBR } from "@/lib/formato";
import { useFotosMembros } from "@/lib/fotos";
import { CARGOS, rotuloCargo } from "@/lib/membros";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/membros/painel")({
  head: () => ({
    meta: [
      { title: "Painel de membros — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Resumo dos cadastros do ministério." },
      { property: "og:title", content: "Painel de membros — AD CRM" },
      { property: "og:description", content: "Resumo dos cadastros do ministério." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MembrosPainel,
});

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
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

const FAIXAS = [
  { rotulo: "Até 11 anos", min: 0, max: 11 },
  { rotulo: "Teens (12 a 17)", min: 12, max: 17 },
  { rotulo: "Jovens (18 a 29)", min: 18, max: 29 },
  { rotulo: "30 anos ou mais", min: 30, max: 200 },
];

/**
 * Total acumulado de membros no fim de cada mês. Começa no mês anterior ao
 * primeiro cadastro (ou 12 meses atrás, o que vier depois), para a curva
 * mostrar a história inteira sem um ano de zeros na frente.
 */
function crescimentoMensal(datas: string[], hoje = new Date()) {
  const ordenadas = [...datas].sort();
  const primeira = ordenadas[0];
  const limite = new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1);
  let inicio = limite;
  if (primeira) {
    const [a, m] = primeira.split("-").map(Number);
    const antesDoPrimeiro = new Date(a!, m! - 2, 1);
    if (antesDoPrimeiro > limite) inicio = antesDoPrimeiro;
  }
  const pontos: { mes: string; rotulo: string; total: number; novos: number }[] = [];
  for (let d = new Date(inicio); d <= hoje; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const fim = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    const ini = iso(d);
    pontos.push({
      mes: ini,
      rotulo: `${MESES[d.getMonth()]}${d.getMonth() === 0 ? ` ${String(d.getFullYear()).slice(2)}` : ""}`,
      total: ordenadas.filter((x) => x <= fim).length,
      novos: ordenadas.filter((x) => x >= ini && x <= fim).length,
    });
  }
  // Pelo menos dois pontos para desenhar uma área.
  if (pontos.length === 1) {
    pontos.unshift({ ...pontos[0]!, rotulo: "", total: pontos[0]!.total - pontos[0]!.novos });
  }
  return pontos;
}

function MembrosPainel() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "membros" }, acesso);
  const fotos = useFotosMembros(pode).data;

  const consulta = useQuery({
    queryKey: ["membros-painel"],
    enabled: pode,
    queryFn: async () => {
      const [cadastros, congregacoes, ministerio] = await Promise.all([
        supabase
          .from("cadastros")
          .select(
            "id, nome_completo, congregacao_id, compartilhou_dados_complementares, data_cadastro, data_nascimento",
          )
          .order("data_cadastro", { ascending: false }),
        supabase.from("congregacoes").select("id, nome"),
        supabase
          .from("membro_ministerio")
          .select("cadastro_id, cargo, data_batismo_aguas, data_batismo_espirito"),
      ]);
      if (cadastros.error) throw cadastros.error;
      if (congregacoes.error) throw congregacoes.error;

      const nomePorId = new Map((congregacoes.data ?? []).map((c) => [c.id, c.nome]));
      const lista = cadastros.data ?? [];
      const hoje = new Date();
      const total = lista.length;

      const completos = lista.filter((c) => c.compartilhou_dados_complementares).length;
      const ultimos30 = lista.filter((c) => c.data_cadastro.slice(0, 10) >= diasAtras(30)).length;

      // Congregações, da maior para a menor; sem congregação vai por último.
      const porCongregacao = new Map<string, number>();
      for (const c of lista) {
        const nome = c.congregacao_id
          ? (nomePorId.get(c.congregacao_id) ?? "—")
          : "Sem congregação";
        porCongregacao.set(nome, (porCongregacao.get(nome) ?? 0) + 1);
      }
      const congregacoesOrdenadas = [...porCongregacao.entries()].sort((a, b) =>
        a[0] === "Sem congregação" ? 1 : b[0] === "Sem congregação" ? -1 : b[1] - a[1],
      );

      const faixas = FAIXAS.map((f) => ({
        ...f,
        total: lista.filter((c) => {
          const idade = idadeEm(c.data_nascimento, hoje);
          return idade != null && idade >= f.min && idade <= f.max;
        }).length,
      }));

      const mesAtual = hoje.getMonth() + 1;
      const aniversariantes = lista
        .filter((c) => Number(c.data_nascimento.slice(5, 7)) === mesAtual)
        .map((c) => {
          const dia = Number(c.data_nascimento.slice(8, 10));
          const idade = idadeEm(c.data_nascimento, new Date(hoje.getFullYear(), 11, 31)) ?? 0;
          return { id: c.id, nome: c.nome_completo, dia, idade };
        })
        .sort((a, b) => a.dia - b.dia);

      // Vida ministerial: só existe depois da migração membros_ficha.
      const temMinisterio = !ministerio.error;
      const fichas = ministerio.data ?? [];
      const idsAtuais = new Set(lista.map((c) => c.id));
      const validas = fichas.filter((f) => idsAtuais.has(f.cadastro_id));
      const batizadosAguas = validas.filter((f) => f.data_batismo_aguas).length;
      const batizadosEspirito = validas.filter((f) => f.data_batismo_espirito).length;
      const porCargo = new Map<string, number>();
      for (const f of validas) if (f.cargo) porCargo.set(f.cargo, (porCargo.get(f.cargo) ?? 0) + 1);

      const nomeCongregacao = (id: string | null) =>
        id ? (nomePorId.get(id) ?? "—") : "Sem congregação";

      return {
        total,
        completos,
        percentualCompletos: total ? Math.round((completos / total) * 100) : 0,
        ultimos30,
        crescimento: crescimentoMensal(
          lista.map((c) => c.data_cadastro.slice(0, 10)),
          hoje,
        ),
        congregacoes: congregacoesOrdenadas,
        faixas,
        aniversariantes,
        temMinisterio,
        batizadosAguas,
        batizadosEspirito,
        porCargo,
        pendentes: lista
          .filter((c) => !c.compartilhou_dados_complementares)
          .slice(0, 5)
          .map((c) => ({
            id: c.id,
            nome: c.nome_completo,
            congregacao: nomeCongregacao(c.congregacao_id),
            data: c.data_cadastro,
          })),
        recentes: lista.slice(0, 5).map((c) => ({
          id: c.id,
          nome: c.nome_completo,
          congregacao: nomeCongregacao(c.congregacao_id),
          data: c.data_cadastro,
        })),
      };
    },
  });

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Painel de membros" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Painel de membros" />
        <SemPermissao mensagem="Sua conta não tem permissão de liderança para ver os membros." />
      </>
    );
  }

  const d = consulta.data;
  const carregando = consulta.isLoading;
  const hoje = new Date();
  const mesNome = MESES_LONGOS[hoje.getMonth()]!;
  const proximoAniversario = d?.aniversariantes.find((a) => a.dia >= hoje.getDate());

  return (
    <>
      <PageHeader
        titulo="Painel de membros"
        descricao="Como o ministério está crescendo e quem precisa de atenção agora."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icone={Users}
          rotulo="Membros cadastrados"
          valor={carregando ? "—" : String(d?.total ?? 0)}
          rodape={
            carregando
              ? " "
              : d?.ultimos30
                ? `+${d.ultimos30} nos últimos 30 dias`
                : "Nenhum cadastro novo nos últimos 30 dias"
          }
        />
        <StatCard
          icone={ClipboardCheck}
          rotulo="Cadastros completos"
          valor={carregando ? "—" : `${d?.percentualCompletos ?? 0}%`}
          rodape={
            carregando ? " " : `${(d?.total ?? 0) - (d?.completos ?? 0)} ainda com dados básicos`
          }
        >
          <div
            className="mt-4 h-1.5 overflow-hidden rounded-full bg-jt-panel-2"
            role="progressbar"
            aria-valuenow={d?.percentualCompletos ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Cadastros completos"
          >
            <div
              className="h-full rounded-full bg-jt-gold transition-[width] duration-500"
              style={{ width: `${d?.percentualCompletos ?? 0}%` }}
            />
          </div>
        </StatCard>
        <StatCard
          icone={Droplets}
          rotulo="Batizados nas águas"
          valor={carregando || !d?.temMinisterio ? "—" : String(d.batizadosAguas)}
          rodape={
            carregando
              ? " "
              : d?.temMinisterio
                ? `${d.batizadosEspirito} batizados com o Espírito Santo`
                : "Disponível após a migração da ficha"
          }
        />
        <StatCard
          icone={Cake}
          rotulo={`Aniversariantes de ${mesNome}`}
          valor={carregando ? "—" : String(d?.aniversariantes.length ?? 0)}
          rodape={
            carregando
              ? " "
              : proximoAniversario
                ? `Próximo: ${proximoAniversario.nome.split(" ")[0]}, dia ${proximoAniversario.dia}`
                : (d?.aniversariantes.length ?? 0) > 0
                  ? "Todos já comemoraram este mês"
                  : "Ninguém faz aniversário este mês"
          }
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Bloco
          titulo="Crescimento do ministério"
          descricao="Total de membros no fim de cada mês"
          className="lg:col-span-2"
          acao={
            d && d.crescimento.length > 1 ? (
              <div className="text-right">
                <p className="num font-display text-2xl font-bold leading-none text-jt-text">
                  {d.total}
                </p>
                <p className="mt-1 text-xs text-jt-muted">hoje</p>
              </div>
            ) : null
          }
        >
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (d?.total ?? 0) === 0 ? (
            <VazioBloco>Os cadastros vão aparecer aqui conforme entrarem.</VazioBloco>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={d?.crescimento ?? []}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="crescimento" x1="0" y1="0" x2="0" y2="1">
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
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "var(--jt-muted)", fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--jt-line)" }}
                    content={({ active, payload }) => {
                      const p = payload?.[0]?.payload as
                        { mes: string; total: number; novos: number } | undefined;
                      if (!active || !p) return null;
                      const [ano, mes] = p.mes.split("-").map(Number);
                      return (
                        <div className="rounded-lg border border-jt-line bg-jt-panel px-3 py-2 text-xs shadow-md">
                          <p className="font-medium text-jt-text">
                            {MESES_LONGOS[mes! - 1]} de {ano}
                          </p>
                          <p className="text-jt-muted">
                            {p.total} membros · {p.novos ? `+${p.novos} no mês` : "nenhum novo"}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="var(--jt-gold)"
                    strokeWidth={2}
                    fill="url(#crescimento)"
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 0, fill: "var(--jt-gold)" }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Bloco>

        <Bloco titulo={`Aniversariantes de ${mesNome}`} descricao="Lembre de parabenizar">
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (d?.aniversariantes.length ?? 0) === 0 ? (
            <VazioBloco>Ninguém faz aniversário em {mesNome}.</VazioBloco>
          ) : (
            <ul className="-mx-2 max-h-64 space-y-0.5 overflow-y-auto">
              {d?.aniversariantes.map((a) => {
                const ehHoje = a.dia === hoje.getDate();
                const passou = a.dia < hoje.getDate();
                return (
                  <li
                    key={a.id}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-2 py-1.5",
                      ehHoje && "bg-jt-gold/10",
                      passou && "opacity-60",
                    )}
                  >
                    <div className="w-8 shrink-0 text-center">
                      <p className="num font-display text-lg font-bold leading-none text-jt-text">
                        {a.dia}
                      </p>
                    </div>
                    <AvatarFoto
                      url={fotos?.get(a.id) ?? null}
                      nome={a.nome}
                      iniciais={iniciais(a.nome)}
                      className="h-7 w-7 text-[10px]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-jt-text">{a.nome}</p>
                      <p className="text-xs text-jt-muted">
                        {ehHoje ? "Hoje! " : ""}
                        {passou ? "fez" : "faz"} {a.idade} anos
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Bloco>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Bloco titulo="Por congregação">
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (
            <Barras
              itens={(d?.congregacoes ?? []).map(([rotulo, total]) => ({ rotulo, total }))}
              total={d?.total ?? 0}
              vazio="Nenhum membro ainda."
            />
          )}
        </Bloco>

        <Bloco titulo="Faixa etária">
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : (
            <Barras
              itens={(d?.faixas ?? []).map((f) => ({ rotulo: f.rotulo, total: f.total }))}
              total={d?.total ?? 0}
              vazio="Nenhum membro ainda."
              mostrarZeros
            />
          )}
        </Bloco>

        <Bloco titulo="Cargos ministeriais">
          {carregando ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : !d?.temMinisterio ? (
            <VazioBloco>Aplique a migração “membros_ficha” para ver os cargos.</VazioBloco>
          ) : d.porCargo.size === 0 ? (
            <VazioBloco>
              Nenhum cargo registrado. Use a aba Vida ministerial na ficha do membro.
            </VazioBloco>
          ) : (
            <Barras
              itens={[...CARGOS.M, ...CARGOS.F]
                .map((c) => ({ rotulo: rotuloCargo(c.valor), total: d.porCargo.get(c.valor) ?? 0 }))
                .filter((c) => c.total > 0)}
              total={[...d.porCargo.values()].reduce((s, n) => s + n, 0)}
              vazio=""
            />
          )}
        </Bloco>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Bloco
          titulo="Cadastros a completar"
          descricao="Ainda sem os dados socioeconômicos"
          acao={
            <Link to="/membros/lista" className="text-xs font-medium text-jt-gold hover:underline">
              Ver lista
            </Link>
          }
        >
          <ListaPessoas
            carregando={carregando}
            pessoas={d?.pendentes ?? []}
            fotos={fotos}
            vazio="Todos os cadastros estão completos."
          />
        </Bloco>
        <Bloco titulo="Entraram por último" descricao="Cadastros mais recentes no CRM">
          <ListaPessoas
            carregando={carregando}
            pessoas={d?.recentes ?? []}
            fotos={fotos}
            vazio="Nenhum cadastro ainda."
          />
        </Bloco>
      </div>
    </>
  );
}

function Barras({
  itens,
  total,
  vazio,
  mostrarZeros = false,
}: {
  itens: { rotulo: string; total: number }[];
  total: number;
  vazio: string;
  mostrarZeros?: boolean;
}) {
  const visiveis = mostrarZeros ? itens : itens.filter((i) => i.total > 0);
  if (total === 0 || visiveis.length === 0) return <VazioBloco>{vazio}</VazioBloco>;
  const maior = Math.max(...visiveis.map((i) => i.total), 1);
  return (
    <ul className="space-y-3">
      {visiveis.map((i) => (
        <li key={i.rotulo}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-jt-text">{i.rotulo}</span>
            <span className="num shrink-0 text-xs text-jt-muted">
              <span className="font-medium text-jt-text">{i.total}</span> (
              {Math.round((i.total / total) * 100)}%)
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-jt-panel-2">
            <div
              className="h-full rounded-full bg-jt-gold"
              style={{ width: `${(i.total / maior) * 100}%`, opacity: i.total ? 1 : 0 }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ListaPessoas({
  carregando,
  pessoas,
  fotos,
  vazio,
}: {
  carregando: boolean;
  pessoas: { id: string; nome: string; congregacao: string; data: string }[];
  fotos: Map<string, string> | undefined;
  vazio: string;
}) {
  if (carregando) return <VazioBloco>Carregando…</VazioBloco>;
  if (pessoas.length === 0) return <VazioBloco>{vazio}</VazioBloco>;
  return (
    <ul className="divide-y divide-jt-line">
      {pessoas.map((m) => (
        <li key={m.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          <AvatarFoto url={fotos?.get(m.id) ?? null} nome={m.nome} iniciais={iniciais(m.nome)} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-jt-text">{m.nome}</p>
            <p className="truncate text-xs text-jt-muted">{m.congregacao}</p>
          </div>
          <span className="num shrink-0 text-xs text-jt-muted">
            {dataParaBR(m.data.slice(0, 10))}
          </span>
        </li>
      ))}
    </ul>
  );
}
