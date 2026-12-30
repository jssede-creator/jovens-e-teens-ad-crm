import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, QrCode, Repeat, Search, UserPlus, Users, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
import { DataCampo, SelectCampo } from "@/components/crm/campos";
import { PageHeader, StatCard, VazioBloco } from "@/components/crm/pagina";
import {
  CamposVisitante,
  validarVisitante,
  VISITANTE_VAZIO,
  type DadosVisitante,
} from "@/components/crm/visitante-campos";
import { EtapaChip, VisitanteDetalheDialog } from "@/components/crm/visitante-detalhe";
import { QrCodeCultoDialog } from "@/components/crm/visitantes-qr";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import { registrarAuditoria } from "@/lib/auditoria";
import { hojeISO, iso } from "@/lib/ebd";
import { dataParaBR, mensagemErro } from "@/lib/formato";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";
import {
  AVISO_MIGRACAO_VISITANTES,
  CAMINHO,
  CHAVE_VISITANTES,
  ETAPAS,
  formatarTelefone,
  PENDENCIAS,
  pendenciaVisitante,
  RESULTADO_REGISTRO,
  useVisitantes,
  type Etapa,
  type Visitante,
} from "@/lib/visitantes";

export const Route = createFileRoute("/_authenticated/visitantes")({
  head: () => ({
    meta: [
      { title: "Visitantes — AD CRM | Jovens e Teens AD" },
      {
        name: "description",
        content: "Quem visitou o culto e em que passo está: boas-vindas, retorno e integração.",
      },
      { property: "og:title", content: "Visitantes — AD CRM" },
      { property: "og:description", content: "Acompanhamento de visitantes do ministério." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VisitantesPagina,
});

type Filtro = "ativos" | "atencao" | Etapa;

function useCongregacoes(habilitado: boolean) {
  return useQuery({
    queryKey: ["congregacoes", "nomes"],
    enabled: habilitado,
    queryFn: async () => {
      const { data, error } = await supabase.from("congregacoes").select("id, nome").order("nome");
      if (error) return [];
      return data ?? [];
    },
  });
}

function VisitantesPagina() {
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "visitantes" }, acesso);
  const consulta = useVisitantes(pode);
  const congregacoes = useCongregacoes(pode);
  const [filtro, setFiltro] = useState<Filtro>("ativos");
  const [busca, setBusca] = useState("");
  const [qrAberto, setQrAberto] = useState(false);
  const [registrarAberto, setRegistrarAberto] = useState(false);
  const [abertoId, setAbertoId] = useState<string | null>(null);

  const todos = useMemo(() => consulta.data ?? [], [consulta.data]);
  const contagens = useMemo(() => {
    const limiteSemana = new Date();
    limiteSemana.setDate(limiteSemana.getDate() - 6);
    const semana = iso(limiteSemana);
    const porEtapa = {} as Record<Etapa, number>;
    let atencao = 0;
    for (const v of todos) {
      porEtapa[v.etapa] = (porEtapa[v.etapa] ?? 0) + 1;
      if (pendenciaVisitante(v)) atencao++;
    }
    return {
      porEtapa,
      atencao,
      semana: todos.filter((v) => v.ultima_visita >= semana).length,
      voltaram: todos.filter((v) => v.visitas >= 2).length,
      membros: porEtapa.integrado ?? 0,
      ativos: todos.filter((v) => v.etapa !== "arquivado" && v.etapa !== "integrado").length,
    };
  }, [todos]);

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Visitantes" />
        <Carregando />
      </>
    );
  }
  if (!pode) {
    return (
      <>
        <PageHeader titulo="Visitantes" />
        <SemPermissao mensagem="Esta área é da recepção. Peça a permissão “Recepção de visitantes” à liderança." />
      </>
    );
  }
  if (consulta.data === null) {
    return (
      <>
        <PageHeader titulo="Visitantes" />
        <VazioBloco>{AVISO_MIGRACAO_VISITANTES}</VazioBloco>
      </>
    );
  }

  const termo = busca.trim().toLowerCase();
  const digitos = termo.replace(/[^0-9]/g, "");
  const lista = todos.filter((v) => {
    if (filtro === "ativos" && (v.etapa === "arquivado" || v.etapa === "integrado")) return false;
    if (filtro === "atencao" && !pendenciaVisitante(v)) return false;
    if (filtro !== "ativos" && filtro !== "atencao" && v.etapa !== filtro) return false;
    if (!termo) return true;
    return (
      v.nome.toLowerCase().includes(termo) || (digitos.length >= 3 && v.telefone.includes(digitos))
    );
  });
  const aberto = todos.find((v) => v.id === abertoId) ?? null;

  const filtros: { chave: Filtro; rotulo: string; n: number }[] = [
    { chave: "ativos", rotulo: "Em acompanhamento", n: contagens.ativos },
    { chave: "atencao", rotulo: "Precisam de atenção", n: contagens.atencao },
    ...CAMINHO.map((e) => ({ chave: e, rotulo: ETAPAS[e].rotulo, n: contagens.porEtapa[e] ?? 0 })),
    { chave: "arquivado", rotulo: "Arquivados", n: contagens.porEtapa.arquivado ?? 0 },
  ];

  return (
    <>
      <PageHeader
        titulo="Visitantes"
        descricao="Quem visitou o culto e em que passo está. A meta: boas-vindas em até 48 horas, e ninguém some sem um contato."
        acoes={
          <>
            <PillButton variante="outline" onClick={() => setQrAberto(true)}>
              <QrCode className="h-4 w-4" aria-hidden /> QR code do culto
            </PillButton>
            <PillButton onClick={() => setRegistrarAberto(true)}>
              <UserPlus className="h-4 w-4" aria-hidden /> Registrar visitante
            </PillButton>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icone={Users}
          rotulo="Vieram nos últimos 7 dias"
          valor={String(contagens.semana)}
        />
        <StatCard
          icone={AlertTriangle}
          rotulo="Precisam de atenção"
          valor={String(contagens.atencao)}
          className={contagens.atencao > 0 ? "border-jt-coral/50" : ""}
        />
        <StatCard
          icone={Repeat}
          rotulo="Voltaram mais de uma vez"
          valor={String(contagens.voltaram)}
        />
        <StatCard icone={UserCheck} rotulo="Viraram membros" valor={String(contagens.membros)} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {filtros.map((f) => (
            <button
              key={f.chave}
              type="button"
              aria-pressed={filtro === f.chave}
              onClick={() => setFiltro(f.chave)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition",
                filtro === f.chave
                  ? "border-jt-blue bg-jt-blue text-white"
                  : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
                f.chave === "atencao" && f.n > 0 && filtro !== f.chave && "border-jt-coral/60",
              )}
            >
              {f.rotulo} <span className="num opacity-70">{f.n}</span>
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-jt-muted"
            aria-hidden
          />
          <TextInput
            value={busca}
            onValueChange={setBusca}
            placeholder="Buscar nome ou telefone"
            className="pl-9"
            aria-label="Buscar visitante"
          />
        </div>
      </div>

      {consulta.isLoading ? (
        <Carregando />
      ) : consulta.error ? (
        <p className="text-sm text-jt-coral">{mensagemErro(consulta.error)}</p>
      ) : lista.length === 0 ? (
        <VazioBloco>
          {todos.length === 0
            ? "Nenhum visitante ainda. Gere o QR code do culto ou registre quem chegou."
            : filtro === "atencao"
              ? "Ninguém esperando contato. Bom trabalho!"
              : "Ninguém neste filtro."}
        </VazioBloco>
      ) : (
        <div className="overflow-x-auto rounded-[20px] border border-jt-line bg-jt-panel">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-jt-line text-left text-xs text-jt-muted">
                <th className="px-4 py-3 font-medium">Visitante</th>
                <th className="px-3 py-3 font-medium">1ª visita</th>
                <th className="px-3 py-3 text-right font-medium">Visitas</th>
                <th className="px-3 py-3 font-medium">Como conheceu</th>
                <th className="px-3 py-3 font-medium">Passo</th>
                <th className="px-3 py-3 font-medium">Padrinho</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-jt-line">
              {lista.map((v) => (
                <LinhaVisitante key={v.id} v={v} onAbrir={() => setAbertoId(v.id)} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <VisitanteDetalheDialog visitante={aberto} onFechar={() => setAbertoId(null)} />
      <QrCodeCultoDialog
        aberto={qrAberto}
        onFechar={() => setQrAberto(false)}
        congregacoes={congregacoes.data ?? []}
      />
      <RegistrarVisitanteDialog
        aberto={registrarAberto}
        onFechar={() => setRegistrarAberto(false)}
        congregacoes={congregacoes.data ?? []}
      />
    </>
  );
}

function LinhaVisitante({ v, onAbrir }: { v: Visitante; onAbrir: () => void }) {
  const pendencia = pendenciaVisitante(v);
  return (
    <tr
      className="cursor-pointer transition hover:bg-jt-panel-2/60"
      onClick={onAbrir}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onAbrir();
        }
      }}
      tabIndex={0}
    >
      <td className="px-4 py-3">
        <p className="font-medium text-jt-text">{v.nome}</p>
        <p className="text-xs text-jt-muted">
          {v.telefone ? formatarTelefone(v.telefone) : "Sem WhatsApp"}
          {v.faixa_idade === "12-17" ? " · menor de 18" : ""}
        </p>
        {pendencia ? (
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-jt-coral">
            <AlertTriangle className="h-3 w-3" aria-hidden /> {PENDENCIAS[pendencia]}
          </p>
        ) : null}
      </td>
      <td className="num px-3 py-3 text-jt-muted">{dataParaBR(v.primeira_visita)}</td>
      <td className="num px-3 py-3 text-right text-jt-text">{v.visitas}</td>
      <td className="px-3 py-3 text-jt-muted">{v.como_conheceu ?? "—"}</td>
      <td className="px-3 py-3">
        <EtapaChip etapa={v.etapa} />
      </td>
      <td className="px-3 py-3 text-jt-muted">{v.padrinho_nome ?? "—"}</td>
    </tr>
  );
}

function RegistrarVisitanteDialog({
  aberto,
  onFechar,
  congregacoes,
}: {
  aberto: boolean;
  onFechar: () => void;
  congregacoes: { id: string; nome: string }[];
}) {
  const qc = useQueryClient();
  const [dados, setDados] = useState<DadosVisitante>(VISITANTE_VAZIO);
  const [data, setData] = useState(hojeISO());
  const [congregacao, setCongregacao] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  const registrar = useMutation({
    mutationFn: async () => {
      const { data: r, error } = await supabase.rpc("visitante_registrar", {
        _nome: dados.nome,
        _telefone: dados.telefone,
        _faixa: dados.faixa,
        _como: dados.como,
        _quer_contato: dados.querContato,
        _resp_nome: dados.respNome,
        _resp_tel: dados.respTel,
        _congregacao_id: congregacao || null,
        _data: data,
      });
      if (error) throw error;
      return r ?? "novo";
    },
    onSuccess: async (r) => {
      void registrarAuditoria({
        acao: "registrar",
        entidade: "visitantes",
        entidadeId: null,
        detalhe: dados.nome,
      });
      setAviso(RESULTADO_REGISTRO[r] ?? "Visitante registrado.");
      setDados(VISITANTE_VAZIO);
      await qc.invalidateQueries({ queryKey: CHAVE_VISITANTES });
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const fechar = () => {
    setErro("");
    setAviso("");
    onFechar();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? fechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">Registrar visitante</DialogTitle>
          <DialogDescription className="text-jt-muted">
            Para quem não usou o QR code. Se o WhatsApp já estiver na lista, conta como mais uma
            visita da mesma pessoa.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setErro("");
            setAviso("");
            const problema = validarVisitante(dados, false);
            if (problema) return setErro(problema);
            registrar.mutate();
          }}
        >
          <CamposVisitante
            dados={dados}
            onChange={setDados}
            telefoneObrigatorio={false}
            falandoComVisitante={false}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Dia da visita</span>
              <DataCampo
                valor={data}
                onValueChange={setData}
                anoInicial={new Date().getFullYear() - 1}
                anoFinal={new Date().getFullYear()}
              />
            </label>
            {congregacoes.length > 0 ? (
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Congregação</span>
                <SelectCampo
                  opcoes={[
                    { valor: "", rotulo: "Sem congregação" },
                    ...congregacoes.map((c) => ({ valor: c.id, rotulo: c.nome })),
                  ]}
                  valor={congregacao}
                  onValueChange={setCongregacao}
                />
              </label>
            ) : null}
          </div>
          {erro ? <p className="text-sm text-jt-coral">{erro}</p> : null}
          {aviso ? <p className="text-sm text-jt-success">{aviso}</p> : null}
          <div className="flex flex-wrap gap-2">
            <PillButton type="submit" disabled={registrar.isPending}>
              {registrar.isPending ? "Salvando…" : "Registrar"}
            </PillButton>
            <PillButton variante="ghost" onClick={fechar}>
              Fechar
            </PillButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
