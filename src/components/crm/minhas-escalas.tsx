import { Link } from "@tanstack/react-router";
import { CalendarCheck, Check, ChevronDown, Clock, MapPin, X } from "lucide-react";
import { useState } from "react";

import { PillButton } from "@/components/cadastro/ui";
import { StatusEscalaChip } from "@/components/crm/escalas-atividade";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { hojeISO } from "@/lib/ebd";
import { useResponderEscala, type MinhaEscala } from "@/lib/escalas";
import { dataParaBR, hora, mensagemErro } from "@/lib/formato";
import { cn } from "@/lib/utils";

function quando(data: string) {
  const hoje = hojeISO();
  if (data === hoje) return "Hoje";
  const [a, m, d] = data.split("-").map(Number);
  const alvo = new Date(a!, m! - 1, d!);
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  if (
    alvo.getFullYear() === amanha.getFullYear() &&
    alvo.getMonth() === amanha.getMonth() &&
    alvo.getDate() === amanha.getDate()
  ) {
    return "Amanhã";
  }
  const semana = alvo.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${dataParaBR(data).slice(0, 5)}`;
}

/** Uma escala da própria pessoa: onde, quando, função, equipe e a resposta. */
export function MinhaEscalaCartao({ escala }: { escala: MinhaEscala }) {
  const responder = useResponderEscala();
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [verEquipe, setVerEquipe] = useState(false);
  const [erro, setErro] = useState("");
  const passou = escala.data < hojeISO();

  return (
    <li
      className={cn(
        "rounded-[20px] border bg-jt-panel p-4",
        escala.status === "pendente" && !passou ? "border-amber-500/60" : "border-jt-line",
        passou && "opacity-70",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-jt-muted">{quando(escala.data)}</p>
          <p className="mt-0.5 font-display text-base font-semibold text-jt-text">
            {escala.funcao}
            {escala.detalhe ? (
              <span className="font-normal text-jt-muted"> · {escala.detalhe}</span>
            ) : null}
          </p>
          <p className="text-sm text-jt-text">{escala.atividade}</p>
        </div>
        <StatusEscalaChip status={escala.status} />
      </div>

      <div className="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-jt-muted">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" aria-hidden />
          {hora(escala.hora_inicio)} às {hora(escala.hora_fim)}
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5" aria-hidden />
          {escala.local ?? escala.congregacao}
        </span>
      </div>

      {escala.observacao ? (
        <p className="mt-2 rounded-lg bg-jt-panel-2 px-2.5 py-1.5 text-xs text-jt-text">
          {escala.observacao}
        </p>
      ) : null}

      {escala.status === "recusado" && escala.motivo ? (
        <p className="mt-2 text-xs text-jt-muted">Seu aviso: “{escala.motivo}”</p>
      ) : null}

      {escala.equipe.length > 1 ? (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setVerEquipe((v) => !v)}
            aria-expanded={verEquipe}
            className="inline-flex items-center gap-1 text-xs font-medium text-jt-gold hover:underline"
          >
            Equipe do dia ({escala.equipe.length})
            <ChevronDown
              className={cn("h-3.5 w-3.5 transition", verEquipe && "rotate-180")}
              aria-hidden
            />
          </button>
          {verEquipe ? (
            <ul className="mt-1.5 space-y-0.5 text-xs">
              {escala.equipe.map((p, i) => (
                <li key={`${p.nome}-${p.funcao}-${i}`} className="flex gap-2">
                  <span className="w-24 shrink-0 truncate text-jt-muted">{p.funcao}</span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-jt-text",
                      p.status === "recusado" && "text-jt-coral line-through",
                    )}
                  >
                    {p.nome}
                    {p.detalhe ? ` · ${p.detalhe}` : ""}
                    {p.status === "confirmado" ? " ✓" : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {!passou ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {escala.status !== "confirmado" ? (
            <PillButton
              className="h-9 px-4 text-[13px]"
              disabled={responder.isPending}
              onClick={() =>
                responder.mutate(
                  { id: escala.id, status: "confirmado" },
                  { onError: (e) => setErro(mensagemErro(e)), onSuccess: () => setErro("") },
                )
              }
            >
              <Check className="h-4 w-4" aria-hidden /> Confirmar
            </PillButton>
          ) : null}
          {escala.status !== "recusado" ? (
            <PillButton
              variante="outline"
              className="h-9 px-4 text-[13px]"
              disabled={responder.isPending}
              onClick={() => {
                setMotivo("");
                setRecusando(true);
              }}
            >
              <X className="h-4 w-4" aria-hidden /> Não posso
            </PillButton>
          ) : null}
        </div>
      ) : null}
      {erro ? <p className="mt-2 text-xs text-jt-coral">{erro}</p> : null}

      <Dialog open={recusando} onOpenChange={setRecusando}>
        <DialogContent className="border-jt-line bg-jt-panel text-jt-text sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Avisar que não pode</DialogTitle>
            <DialogDescription className="text-jt-muted">
              {escala.funcao} em {quando(escala.data).toLowerCase()}. Quem monta a escala recebe o
              aviso para colocar outra pessoa.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Motivo (opcional). Ex.: vou viajar neste fim de semana"
            className="min-h-20 border-jt-line bg-jt-panel"
            aria-label="Motivo"
          />
          <DialogFooter>
            <PillButton variante="ghost" onClick={() => setRecusando(false)}>
              Cancelar
            </PillButton>
            <PillButton
              disabled={responder.isPending}
              onClick={() =>
                responder.mutate(
                  { id: escala.id, status: "recusado", motivo },
                  {
                    onSuccess: () => {
                      setErro("");
                      setRecusando(false);
                    },
                    onError: (e) => setErro(mensagemErro(e)),
                  },
                )
              }
            >
              Enviar aviso
            </PillButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}

/** Bloco "Minhas escalas" da tela inicial: só aparece para quem está escalado. */
export function MinhasEscalasResumo({ escalas }: { escalas: MinhaEscala[] }) {
  const hoje = hojeISO();
  const proximas = escalas.filter((e) => e.data >= hoje).slice(0, 3);
  if (proximas.length === 0) return null;
  return (
    <section>
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-jt-text">
          <CalendarCheck className="h-4 w-4 text-jt-gold" aria-hidden />
          Minhas escalas
        </h2>
        <Link to="/perfil/escalas" className="text-xs font-medium text-jt-blue hover:underline">
          Ver todas →
        </Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {proximas.map((e) => (
          <MinhaEscalaCartao key={e.id} escala={e} />
        ))}
      </ul>
    </section>
  );
}
