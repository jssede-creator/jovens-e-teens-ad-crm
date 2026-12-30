import { Link } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { useState } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAcesso } from "@/hooks/use-acesso";
import {
  rotuloAlerta,
  rotuloOrigem,
  useAlertas,
  useMarcarAlertasLidos,
  useResolverAlerta,
} from "@/lib/alertas";
import { dataParaBR } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * Sino do topo: alertas pastorais de ausência abertos que a conta pode ver.
 * O contador mostra os que ela ainda não viu; abrir o sino marca como vistos.
 */
const classeNome = "block truncate text-sm font-medium text-jt-text hover:text-jt-gold";

export function SinoAlertas() {
  const { data: acesso } = useAcesso();
  const lideranca = podeVer({ tipo: "modulo", modulo: "analytics" }, acesso);
  // Professores e responsáveis podem não ter módulo nenhum: o banco filtra o que cada um vê.
  const consulta = useAlertas(Boolean(acesso));
  const marcar = useMarcarAlertasLidos();
  const resolver = useResolverAlerta();
  const [aberto, setAberto] = useState(false);

  const abertos = (consulta.data?.alertas ?? []).filter((a) => a.status === "aberto");
  const naoLidos = abertos.filter((a) => !consulta.data?.lidos.has(a.id));

  const abrir = (v: boolean) => {
    setAberto(v);
    if (v && naoLidos.length > 0) marcar.mutate(naoLidos.map((a) => a.id));
  };

  return (
    <Popover open={aberto} onOpenChange={abrir}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={
            naoLidos.length
              ? `Notificações: ${naoLidos.length} alerta${naoLidos.length === 1 ? "" : "s"} novo${naoLidos.length === 1 ? "" : "s"}`
              : "Notificações"
          }
          className="relative rounded-lg p-2 text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
        >
          <Bell className="h-5 w-5" aria-hidden />
          {naoLidos.length > 0 ? (
            <span className="num absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-jt-coral px-1 text-[10px] font-semibold leading-none text-white">
              {naoLidos.length > 9 ? "9+" : naoLidos.length}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-2rem))] border-jt-line bg-jt-panel p-0 text-jt-text"
      >
        <div className="border-b border-jt-line px-4 py-3">
          <p className="text-sm font-semibold">Alertas de ausência</p>
          <p className="text-xs text-jt-muted">
            Quem chegou ao limite de faltas seguidas na EBD ou nas atividades fixas.
          </p>
        </div>

        {consulta.data === null ? (
          <p className="px-4 py-6 text-center text-xs text-jt-muted">
            Os alertas aparecem aqui depois que a migração alerta_ausencia for aplicada.
          </p>
        ) : abertos.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-jt-muted">
            Nenhum alerta aberto. Quando alguém acumular faltas seguidas, ele aparece aqui.
          </p>
        ) : (
          <ul className="max-h-80 divide-y divide-jt-line overflow-y-auto">
            {abertos.slice(0, 15).map((a) => (
              <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                <span
                  className={cn(
                    "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                    consulta.data?.lidos.has(a.id) ? "bg-transparent" : "bg-jt-coral",
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  {lideranca ? (
                    <Link
                      to="/analytics/pessoas/$cadastroId"
                      params={{ cadastroId: a.cadastro_id }}
                      onClick={() => setAberto(false)}
                      className={classeNome}
                    >
                      {a.cadastro_nome}
                    </Link>
                  ) : a.origem === "atividade" ? (
                    <Link
                      to="/atividades/lista/$atividadeId"
                      params={{ atividadeId: a.referencia_id }}
                      onClick={() => setAberto(false)}
                      className={classeNome}
                    >
                      {a.cadastro_nome}
                    </Link>
                  ) : (
                    <Link
                      to="/ebd/classes/$turmaId"
                      params={{ turmaId: a.referencia_id }}
                      onClick={() => setAberto(false)}
                      className={classeNome}
                    >
                      {a.cadastro_nome}
                    </Link>
                  )}
                  <p className="text-xs text-jt-coral">{rotuloAlerta(a)}</p>
                  <p className="num truncate text-xs text-jt-muted">
                    {rotuloOrigem(a)}
                    {a.desde ? `, desde ${dataParaBR(a.desde)}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  title="Marcar como resolvido"
                  aria-label={`Marcar o alerta de ${a.cadastro_nome} como resolvido`}
                  disabled={resolver.isPending}
                  onClick={() => resolver.mutate(a.id)}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2 hover:text-jt-success"
                >
                  <CheckCheck className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}

        {lideranca ? (
          <div className="border-t border-jt-line px-4 py-2.5">
            <Link
              to="/analytics/cuidado"
              onClick={() => setAberto(false)}
              className="text-xs font-medium text-jt-gold hover:underline"
            >
              Abrir o Cuidado pastoral
            </Link>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
