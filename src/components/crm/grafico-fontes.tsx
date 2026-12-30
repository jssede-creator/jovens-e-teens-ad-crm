import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { FONTES, ORDEM_FONTES, type Fonte, type PontoMensal } from "@/lib/analytics";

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

/**
 * Presenças por mês, empilhadas por fonte (EBD, eventos, ensaios, Papo reto e atividades fixas).
 * A legenda traz o total de cada fonte, então a cor nunca é a única pista.
 */
export function GraficoFontes({ dados, altura = 256 }: { dados: PontoMensal[]; altura?: number }) {
  const totais = Object.fromEntries(
    ORDEM_FONTES.map((f) => [f, dados.reduce((s, p) => s + p[f], 0)]),
  ) as Record<Fonte, number>;
  // Fontes sem nenhuma presença no período saem do gráfico, mas a cor das outras não muda.
  const visiveis = ORDEM_FONTES.filter((f) => totais[f] > 0);
  const topo = visiveis[visiveis.length - 1];

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-jt-muted">
        {ORDEM_FONTES.map((f) => (
          <li key={f} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-[3px]"
              style={{ backgroundColor: FONTES[f].cor }}
              aria-hidden
            />
            {FONTES[f].rotulo}
            <span className="num font-medium text-jt-text">{totais[f]}</span>
          </li>
        ))}
      </ul>
      <div style={{ height: altura }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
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
              cursor={{ fill: "var(--jt-panel-2)" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as PontoMensal | undefined;
                if (!active || !p) return null;
                const [ano, mes] = p.mes.split("-").map(Number);
                const total = ORDEM_FONTES.reduce((s, f) => s + p[f], 0);
                return (
                  <div className="min-w-40 rounded-lg border border-jt-line bg-jt-panel px-3 py-2 text-xs shadow-md">
                    <p className="mb-1 font-medium text-jt-text">
                      {MESES_LONGOS[mes! - 1]} de {ano}
                    </p>
                    {ORDEM_FONTES.map((f) => (
                      <p key={f} className="flex items-center justify-between gap-4 text-jt-muted">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-[2px]"
                            style={{ backgroundColor: FONTES[f].cor }}
                            aria-hidden
                          />
                          {FONTES[f].rotulo}
                        </span>
                        <span className="num text-jt-text">{p[f]}</span>
                      </p>
                    ))}
                    <p className="mt-1 flex justify-between border-t border-jt-line pt-1 text-jt-text">
                      Total <span className="num font-medium">{total}</span>
                    </p>
                  </div>
                );
              }}
            />
            {visiveis.map((f) => (
              <Bar
                key={f}
                dataKey={f}
                stackId="presencas"
                fill={FONTES[f].cor}
                stroke="var(--jt-panel)"
                strokeWidth={2}
                maxBarSize={36}
                radius={f === topo ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
