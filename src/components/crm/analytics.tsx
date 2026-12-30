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
