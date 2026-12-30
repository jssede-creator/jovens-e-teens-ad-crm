import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Search, X } from "lucide-react";
import { useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
import { DataCampo, SelectCampo } from "@/components/crm/campos";
import { AvatarIniciais } from "@/components/crm/pagina";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { registrarAuditoria } from "@/lib/auditoria";
import { hojeISO, iniciais } from "@/lib/ebd";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { cn } from "@/lib/utils";
import {
  CANAIS_CONTATO,
  ETAPAS,
  formatarTelefone,
  linkWhatsAppMensagem,
  mensagemBoasVindas,
  PENDENCIAS,
  pendenciaVisitante,
  rotuloFaixa,
  useAtualizarVisitante,
  useExcluirVisitante,
  useHistoricoVisitante,
  useRegistrarContato,
  useRegistrarVisita,
  type Etapa,
  type Visitante,
} from "@/lib/visitantes";

export function EtapaChip({ etapa }: { etapa: Etapa }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
        ETAPAS[etapa].classe,
      )}
    >
      {ETAPAS[etapa].rotulo}
    </span>
  );
}

type Painel = null | "contato" | "visita" | "padrinho" | "membro" | "excluir";

/** Busca de membros (cadastros) para padrinho ou vínculo. */
function BuscaCadastro({
  onEscolher,
  sugestao,
}: {
  onEscolher: (c: { id: string; nome: string }) => void;
  sugestao?: string;
}) {
  const [busca, setBusca] = useState(sugestao ?? "");
  const termo = busca.trim();
  const resultado = useQuery({
    queryKey: ["visitante-busca-cadastro", termo],
    enabled: termo.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("visitante_buscar_cadastros", { _busca: termo });
      if (error) throw error;
      return data ?? [];
    },
  });
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-jt-muted"
          aria-hidden
        />
        <TextInput
          value={busca}
          onValueChange={setBusca}
          placeholder="Nome ou telefone do membro"
          className="pl-9"
          aria-label="Buscar membro"
        />
      </div>
      {termo.length < 2 ? null : resultado.isLoading ? (
        <p className="text-xs text-jt-muted">Buscando…</p>
      ) : resultado.error ? (
        <p className="text-xs text-jt-coral">{mensagemErro(resultado.error)}</p>
      ) : (resultado.data ?? []).length === 0 ? (
        <p className="text-xs text-jt-muted">Nenhum cadastro encontrado.</p>
      ) : (
        <ul className="max-h-56 divide-y divide-jt-line overflow-y-auto rounded-xl border border-jt-line">
          {(resultado.data ?? []).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onEscolher({ id: c.id, nome: c.nome })}
                className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-jt-panel-2"
              >
                <AvatarIniciais texto={iniciais(c.nome)} tamanho="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-jt-text">{c.nome}</span>
                  <span className="block truncate text-xs text-jt-muted">
                    {[formatarTelefone(c.telefone), c.congregacao].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function VisitanteDetalheDialog({
  visitante: v,
  onFechar,
}: {
  visitante: Visitante | null;
  onFechar: () => void;
}) {
  const [painel, setPainel] = useState<Painel>(null);
  const [canal, setCanal] = useState("whatsapp");
  const [obs, setObs] = useState("");
  const [dataVisita, setDataVisita] = useState(hojeISO());
  const [erro, setErro] = useState("");
  const historico = useHistoricoVisitante(v?.id ?? null);
  const atualizar = useAtualizarVisitante();
  const contato = useRegistrarContato();
  const visita = useRegistrarVisita();
  const excluir = useExcluirVisitante();

  const fechar = () => {
    setPainel(null);
    setObs("");
    setErro("");
    onFechar();
  };
  const abrir = (p: Painel) => {
    setErro("");
    setPainel(painel === p ? null : p);
  };
  const falhou = (e: unknown) => setErro(mensagemErro(e));

  if (!v) {
    return (
      <Dialog open={false}>
        <DialogContent />
      </Dialog>
    );
  }

  const pendencia = pendenciaVisitante(v);
  const whats = v.quer_contato
    ? linkWhatsAppMensagem(v.telefone, mensagemBoasVindas(v.nome))
    : null;
  const whatsResp = linkWhatsAppMensagem(v.responsavel_legal_telefone, "");

  const darBoasVindas = () => {
    if (!whats) return;
    window.open(whats, "_blank", "noopener");
    contato.mutate(
      { id: v.id, canal: "whatsapp", observacao: "Mensagem de boas-vindas" },
      { onError: falhou },
    );
  };

  const mudarEtapa = (etapa: Etapa) => {
    setErro("");
    atualizar.mutate(
      { id: v.id, campos: { etapa } },
      {
        onError: falhou,
        onSuccess: () =>
          void registrarAuditoria({
            acao: "visitante_etapa",
            entidade: "visitantes",
            entidadeId: v.id,
            detalhe: `${v.nome}: ${ETAPAS[etapa].rotulo}`,
          }),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(aberto) => (!aberto ? fechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 font-display">
            {v.nome} <EtapaChip etapa={v.etapa} />
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            {v.visitas === 1
              ? `Veio em ${dataParaBR(v.primeira_visita)}`
              : `${v.visitas} visitas · a primeira em ${dataParaBR(v.primeira_visita)}, a última em ${dataParaBR(v.ultima_visita)}`}
            {v.origem === "qr" ? " · chegou pelo QR code" : " · registrado pela recepção"}
          </DialogDescription>
        </DialogHeader>

        {pendencia ? (
          <p className="rounded-xl bg-jt-coral/10 px-3 py-2 text-sm text-jt-coral">
            {PENDENCIAS[pendencia]}
          </p>
        ) : null}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-jt-muted">WhatsApp</dt>
          <dd>
            {v.telefone ? formatarTelefone(v.telefone) : "—"}
            {!v.quer_contato ? (
              <span className="ml-2 text-xs text-jt-muted">(prefere não receber mensagem)</span>
            ) : null}
          </dd>
          <dt className="text-jt-muted">Idade</dt>
          <dd>{rotuloFaixa(v.faixa_idade)}</dd>
          {v.responsavel_legal_nome ? (
            <>
              <dt className="text-jt-muted">Responsável</dt>
              <dd>
                {v.responsavel_legal_nome}
                {v.responsavel_legal_telefone ? (
                  whatsResp ? (
                    <a
                      href={whatsResp}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-2 text-jt-gold hover:underline"
                    >
                      {formatarTelefone(v.responsavel_legal_telefone)}
                    </a>
                  ) : (
                    ` · ${formatarTelefone(v.responsavel_legal_telefone)}`
                  )
                ) : null}
              </dd>
            </>
          ) : null}
          <dt className="text-jt-muted">Como conheceu</dt>
          <dd>{v.como_conheceu ?? "—"}</dd>
          {v.congregacao ? (
            <>
              <dt className="text-jt-muted">Congregação</dt>
              <dd>{v.congregacao}</dd>
            </>
          ) : null}
          <dt className="text-jt-muted">Padrinho</dt>
          <dd>{v.padrinho_nome ?? "Ninguém ainda"}</dd>
          {v.cadastro_nome ? (
            <>
              <dt className="text-jt-muted">Cadastro</dt>
              <dd>{v.cadastro_nome}</dd>
            </>
          ) : null}
        </dl>

        <div className="flex flex-wrap gap-2">
          {whats ? (
            <PillButton onClick={darBoasVindas} disabled={contato.isPending}>
              <MessageCircle className="h-4 w-4" aria-hidden /> Dar boas-vindas
            </PillButton>
          ) : null}
          <PillButton variante="outline" onClick={() => abrir("contato")}>
            Registrar contato
          </PillButton>
          <PillButton variante="outline" onClick={() => abrir("visita")}>
            Registrar visita
          </PillButton>
          <PillButton variante="outline" onClick={() => abrir("padrinho")}>
            {v.padrinho_cadastro_id ? "Trocar padrinho" : "Definir padrinho"}
          </PillButton>
          {v.etapa !== "integrado" ? (
            <PillButton variante="outline" onClick={() => abrir("membro")}>
              Tornar membro
            </PillButton>
          ) : null}
        </div>

        {painel === "contato" ? (
          <form
            className="space-y-3 rounded-xl border border-jt-line p-4"
            onSubmit={(e) => {
              e.preventDefault();
              setErro("");
              contato.mutate(
                { id: v.id, canal, observacao: obs },
                {
                  onError: falhou,
                  onSuccess: () => {
                    setObs("");
                    setPainel(null);
                  },
                },
              );
            }}
          >
            <p className="text-sm font-medium">Como foi o contato?</p>
            <SelectCampo
              opcoes={CANAIS_CONTATO.map((c) => ({ valor: c.valor, rotulo: c.rotulo }))}
              valor={canal}
              onValueChange={setCanal}
            />
            <textarea
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="O que conversaram (opcional)"
              className="w-full rounded-lg border border-jt-line bg-jt-panel px-3 py-2 text-base text-jt-text sm:text-sm"
            />
            <PillButton type="submit" disabled={contato.isPending}>
              {contato.isPending ? "Salvando…" : "Salvar contato"}
            </PillButton>
          </form>
        ) : null}

        {painel === "visita" ? (
          <form
            className="space-y-3 rounded-xl border border-jt-line p-4"
            onSubmit={(e) => {
              e.preventDefault();
              setErro("");
              visita.mutate(
                { id: v.id, data: dataVisita },
                { onError: falhou, onSuccess: () => setPainel(null) },
              );
            }}
          >
            <p className="text-sm font-medium">Em que dia a pessoa veio?</p>
            <DataCampo
              valor={dataVisita}
              onValueChange={setDataVisita}
              anoInicial={new Date().getFullYear() - 1}
              anoFinal={new Date().getFullYear()}
            />
            <PillButton type="submit" disabled={visita.isPending || !dataVisita}>
              {visita.isPending ? "Salvando…" : "Registrar visita"}
            </PillButton>
          </form>
        ) : null}

        {painel === "padrinho" ? (
          <div className="space-y-3 rounded-xl border border-jt-line p-4">
            <p className="text-sm font-medium">Quem vai acompanhar {v.nome.split(" ")[0]}?</p>
            <p className="text-xs text-jt-muted">
              Um líder ou jovem da igreja que fica de olho, convida para a célula e manda mensagem.
              Com padrinho, o visitante passa para “{ETAPAS.acompanhamento.rotulo}”.
            </p>
            <BuscaCadastro
              onEscolher={(c) =>
                atualizar.mutate(
                  {
                    id: v.id,
                    campos: {
                      padrinho_cadastro_id: c.id,
                      ...(v.etapa === "integrado" ? {} : { etapa: "acompanhamento" as const }),
                    },
                  },
                  { onError: falhou, onSuccess: () => setPainel(null) },
                )
              }
            />
            {v.padrinho_cadastro_id ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs text-jt-coral hover:underline"
                onClick={() =>
                  atualizar.mutate(
                    { id: v.id, campos: { padrinho_cadastro_id: null } },
                    { onError: falhou, onSuccess: () => setPainel(null) },
                  )
                }
              >
                <X className="h-3 w-3" aria-hidden /> Tirar o padrinho
              </button>
            ) : null}
          </div>
        ) : null}

        {painel === "membro" ? (
          <div className="space-y-3 rounded-xl border border-jt-line p-4">
            <p className="text-sm font-medium">Ligar ao cadastro de membro</p>
            <p className="text-xs text-jt-muted">
              Quando o visitante preenche a ficha de membro, procure o cadastro dele aqui. O
              histórico de visitas fica junto, e ele sai da lista de acompanhamento.
            </p>
            <BuscaCadastro
              sugestao={v.telefone.length >= 10 ? v.telefone.slice(-8) : v.nome}
              onEscolher={(c) =>
                atualizar.mutate(
                  { id: v.id, campos: { cadastro_id: c.id, etapa: "integrado" } },
                  {
                    onError: falhou,
                    onSuccess: () => {
                      setPainel(null);
                      void registrarAuditoria({
                        acao: "visitante_integrado",
                        entidade: "visitantes",
                        entidadeId: v.id,
                        detalhe: `${v.nome} → ${c.nome}`,
                      });
                    },
                  },
                )
              }
            />
          </div>
        ) : null}

        {erro ? <p className="text-sm text-jt-coral">{erro}</p> : null}

        <div className="space-y-2">
          <p className="text-xs font-medium text-jt-muted">Histórico</p>
          {historico.isLoading ? (
            <p className="text-xs text-jt-muted">Carregando…</p>
          ) : historico.error ? (
            <p className="text-xs text-jt-coral">{mensagemErro(historico.error)}</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {[
                ...(historico.data?.contatos ?? []).map((c) => ({
                  chave: `c${c.id}`,
                  quando: c.created_at,
                  texto: `${CANAIS_CONTATO.find((x) => x.valor === c.canal)?.rotulo ?? c.canal}${c.autor_nome ? ` por ${c.autor_nome}` : ""}${c.observacao ? `: ${c.observacao}` : ""}`,
                  tipo: "contato" as const,
                })),
                ...(historico.data?.visitas ?? []).map((x) => ({
                  chave: `v${x.id}`,
                  quando: `${x.data}T12:00:00`,
                  texto: x.origem === "qr" ? "Visita (pelo QR code)" : "Visita",
                  tipo: "visita" as const,
                })),
              ]
                .sort((a, b) => b.quando.localeCompare(a.quando))
                .map((h) => (
                  <li key={h.chave} className="flex gap-3">
                    <span className="num w-20 shrink-0 text-xs leading-5 text-jt-muted">
                      {dataParaBR(h.quando)}
                    </span>
                    <span
                      className={cn(
                        "min-w-0 flex-1 break-words",
                        h.tipo === "visita" ? "text-jt-text" : "text-jt-muted",
                      )}
                    >
                      {h.texto}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-jt-line pt-4 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-jt-muted">Passo</span>
            <SelectCampo
              className="h-9 w-44"
              opcoes={(Object.keys(ETAPAS) as Etapa[])
                .filter((e) => e !== "integrado" || v.cadastro_id)
                .map((e) => ({ valor: e, rotulo: ETAPAS[e].rotulo }))}
              valor={v.etapa}
              onValueChange={(e) => mudarEtapa(e as Etapa)}
            />
          </label>
          {painel === "excluir" ? (
            <span className="ml-auto flex items-center gap-2">
              <span className="text-xs text-jt-muted">Apagar tudo deste visitante?</span>
              <PillButton
                variante="outline"
                className="border-jt-coral text-jt-coral"
                disabled={excluir.isPending}
                onClick={() =>
                  excluir.mutate(v.id, {
                    onError: falhou,
                    onSuccess: () => {
                      void registrarAuditoria({
                        acao: "excluir",
                        entidade: "visitantes",
                        entidadeId: v.id,
                        detalhe: v.nome,
                      });
                      fechar();
                    },
                  })
                }
              >
                Excluir
              </PillButton>
              <PillButton variante="ghost" onClick={() => setPainel(null)}>
                Cancelar
              </PillButton>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => abrir("excluir")}
              className="ml-auto text-xs text-jt-coral hover:underline"
            >
              Excluir (a pedido da pessoa, LGPD)
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
