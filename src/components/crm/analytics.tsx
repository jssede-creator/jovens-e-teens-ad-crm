import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { NIVEIS, PERIODOS, type Nivel, type Periodo } from "@/lib/analytics";
import { cn } from "@/lib/utils";

/** Escolha do período (3, 6 ou 12 meses), no padrão de abas redondas do CRM. */
export function PeriodoSeletor({
  valor,
  onChange,
}: {
  valor: Periodo;
  onChange: (p: Periodo) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Período"
      className="inline-flex rounded-full border border-jt-line bg-jt-panel p-1"
    >
      {PERIODOS.map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={valor === p}
          onClick={() => onChange(p)}
          className={cn(
            "min-h-8 rounded-full px-4 text-xs font-medium transition",
            valor === p ? "bg-jt-blue text-white" : "text-jt-muted hover:text-jt-text",
          )}
        >
          {p === 12 ? "12 meses" : `${p} meses`}
        </button>
      ))}
    </div>
  );
}

export function BadgeNivel({ nivel }: { nivel: Nivel }) {
  return (
    <Badge
      title={NIVEIS[nivel].descricao}
      className={cn("border-transparent font-normal", NIVEIS[nivel].classe)}
    >
      {NIVEIS[nivel].rotulo}
    </Badge>
  );
}

/**
 * Variação em relação ao período anterior. "melhorQuando" diz se subir é bom
 * (ativos) ou ruim (afastados); a cor segue isso, e o texto diz a direção.
 */
export function Tendencia({
  atual,
  anterior,
  unidade = "",
  melhorQuando = "sobe",
}: {
  atual: number | null;
  anterior: number | null;
  unidade?: string;
  melhorQuando?: "sobe" | "desce";
}) {
  if (atual == null || anterior == null) {
    return <span>Sem dados do período anterior para comparar</span>;
  }
  const diferenca = atual - anterior;
  if (diferenca === 0) {
    return (
      <span className="inline-flex items-center gap-1">
        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        Igual ao período anterior
      </span>
    );
  }
  const subiu = diferenca > 0;
  const bom = subiu === (melhorQuando === "sobe");
  const Icone = subiu ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={cn(
          "num inline-flex items-center gap-0.5 font-medium",
          bom ? "text-jt-success" : "text-jt-coral",
        )}
      >
        <Icone className="h-3.5 w-3.5" aria-hidden />
        {subiu ? "+" : "−"}
        {Math.abs(diferenca)}
        {unidade}
      </span>
      em relação ao período anterior ({anterior}
      {unidade})
    </span>
  );
}
