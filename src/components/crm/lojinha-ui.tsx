import { Coffee, HardHat, Package, Shirt, Sparkles, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { STATUS_RESERVA, SITUACOES, type SituacaoProduto, type StatusReserva } from "@/lib/lojinha";

/** Peças visuais da Lojinha. */

const ICONE_CATEGORIA: Record<string, LucideIcon> = {
  Camiseta: Shirt,
  Blusa: Shirt,
  Boné: HardHat,
  Caneca: Coffee,
  Bóton: Sparkles,
};

const FUNDO_CATEGORIA: Record<string, string> = {
  Camiseta: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
  Blusa: "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
  Boné: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  Caneca: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  Bóton: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
};

/** Foto do produto; sem foto, um ícone da categoria num fundo colorido. */
export function FotoProduto({
  url,
  nome,
  categoria,
  className,
  iconeClasse = "h-6 w-6",
}: {
  url: string | null | undefined;
  nome: string;
  categoria: string;
  className?: string;
  iconeClasse?: string;
}) {
  const Icone = ICONE_CATEGORIA[categoria] ?? Package;
  if (url) {
    return <img src={url} alt={nome} loading="lazy" className={cn("object-cover", className)} />;
  }
  return (
    <div
      className={cn(
        "grid place-items-center",
        FUNDO_CATEGORIA[categoria] ?? "bg-jt-panel-2 text-jt-muted",
        className,
      )}
      aria-hidden
    >
      <Icone className={iconeClasse} />
    </div>
  );
}

export function SeloSituacao({ situacao }: { situacao: SituacaoProduto }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium",
        SITUACOES[situacao].classe,
      )}
    >
      {SITUACOES[situacao].rotulo}
    </span>
  );
}

export function SeloReserva({ status }: { status: StatusReserva }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
        STATUS_RESERVA[status].classe,
      )}
    >
      {STATUS_RESERVA[status].rotulo}
    </span>
  );
}
