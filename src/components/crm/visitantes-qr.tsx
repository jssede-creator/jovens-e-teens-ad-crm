import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Printer, QrCode } from "lucide-react";
import { useMemo, useState } from "react";

import { PillButton, TextInput } from "@/components/cadastro/ui";
import { SelectCampo } from "@/components/crm/campos";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { registrarAuditoria } from "@/lib/auditoria";
import { mensagemErro } from "@/lib/formato";
import { qrCodeTexto } from "@/lib/qrcode-texto";
import { CHAVE_VISITANTES } from "@/lib/visitantes";

const VALIDADES = [
  { valor: "3", rotulo: "3 horas" },
  { valor: "6", rotulo: "6 horas" },
  { valor: "12", rotulo: "12 horas" },
  { valor: "24", rotulo: "24 horas" },
  { valor: "72", rotulo: "3 dias (evento)" },
];

type Codigo = {
  codigo: string;
  rotulo: string;
  valido_ate: string;
  usos: number;
  congregacao_id: string | null;
};

function linkDoCodigo(codigo: string) {
  return `${window.location.origin}/visita/${codigo}`;
}

/** Caminho SVG dos módulos escuros, com 4 módulos de margem. */
function caminhoQr(matriz: boolean[][]): { d: string; lado: number } {
  const margem = 4;
  let d = "";
  matriz.forEach((linha, y) =>
    linha.forEach((escuro, x) => {
      if (escuro) d += `M${x + margem} ${y + margem}h1v1h-1z`;
    }),
  );
  return { d, lado: matriz.length + margem * 2 };
}

export function QrSvg({ texto, className }: { texto: string; className?: string }) {
  const { d, lado } = useMemo(() => caminhoQr(qrCodeTexto(texto)), [texto]);
  return (
    <svg
      viewBox={`0 0 ${lado} ${lado}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code para ${texto}`}
      className={className}
    >
      <rect width={lado} height={lado} fill="#fff" />
      <path d={d} fill="#0f172a" />
    </svg>
  );
}

function rotuloPadrao() {
  const hoje = new Date();
  const dia = hoje.toLocaleDateString("pt-BR", { weekday: "long" });
  const data = hoje.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `Culto de ${dia}, ${data}`;
}

function imprimir(c: Codigo) {
  const link = linkDoCodigo(c.codigo);
  const { d, lado } = caminhoQr(qrCodeTexto(link));
  const janela = window.open("", "_blank");
  if (!janela) return;
  const escapar = (t: string) =>
    t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  janela.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<title>QR code — ${escapar(c.rotulo)}</title>
<style>
  body{font-family:Inter,system-ui,sans-serif;color:#0f172a;text-align:center;margin:0;padding:48px 24px}
  h1{font-size:40px;margin:0 0 8px}
  p{font-size:20px;margin:0 0 32px;color:#475569}
  svg{width:min(80vw,520px);height:auto}
  small{display:block;margin-top:24px;font-size:14px;color:#64748b}
</style></head><body>
<h1>Seja bem-vindo!</h1>
<p>Aponte a câmera do celular e deixe seu contato.</p>
<svg viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges"><rect width="${lado}" height="${lado}" fill="#fff"/><path d="${d}" fill="#0f172a"/></svg>
<small>${escapar(c.rotulo)} · ${escapar(link)}</small>
<script>window.onload=function(){window.print()}</script>
</body></html>`);
  janela.document.close();
}

export function QrCodeCultoDialog({
  aberto,
  onFechar,
  congregacoes,
}: {
  aberto: boolean;
  onFechar: () => void;
  congregacoes: { id: string; nome: string }[];
}) {
  const qc = useQueryClient();
  const [rotulo, setRotulo] = useState(rotuloPadrao);
  const [congregacao, setCongregacao] = useState("");
  const [horas, setHoras] = useState("6");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState("");

  const ativos = useQuery({
    queryKey: [...CHAVE_VISITANTES, "codigos"],
    enabled: aberto,
    queryFn: async (): Promise<Codigo[]> => {
      const { data, error } = await supabase
        .from("visita_codigos")
        .select("codigo, rotulo, valido_ate, usos, congregacao_id")
        .eq("ativo", true)
        .gt("valido_ate", new Date().toISOString())
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const gerar = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("visita_gerar_codigo", {
        _rotulo: rotulo,
        _congregacao_id: congregacao || null,
        _horas: Number(horas),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async (codigo) => {
      setSelecionado(codigo);
      void registrarAuditoria({
        acao: "gerar_qr",
        entidade: "visita_codigos",
        entidadeId: null,
        detalhe: rotulo,
      });
      await qc.invalidateQueries({ queryKey: [...CHAVE_VISITANTES, "codigos"] });
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const encerrar = useMutation({
    mutationFn: async (codigo: string) => {
      const { error } = await supabase
        .from("visita_codigos")
        .update({ ativo: false })
        .eq("codigo", codigo);
      if (error) throw error;
    },
    onSuccess: async (_d, codigo) => {
      if (selecionado === codigo) setSelecionado(null);
      await qc.invalidateQueries({ queryKey: [...CHAVE_VISITANTES, "codigos"] });
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const lista = ativos.data ?? [];
  const atual = lista.find((c) => c.codigo === selecionado) ?? lista[0] ?? null;

  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setErro("Não deu para copiar. Selecione o link e copie à mão.");
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-jt-line bg-jt-panel text-jt-text sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <QrCode className="h-5 w-5" aria-hidden /> QR code do culto
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            Cada culto tem o seu código, que expira sozinho. Mostre na tela ou imprima e deixe na
            recepção: o visitante aponta a câmera e preenche o contato no próprio celular.
          </DialogDescription>
        </DialogHeader>

        {atual ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-jt-line bg-white p-4">
            <QrSvg texto={linkDoCodigo(atual.codigo)} className="h-auto w-full max-w-[280px]" />
            <div className="text-center">
              <p className="text-sm font-medium text-slate-900">{atual.rotulo}</p>
              <p className="text-xs text-slate-500">
                Vale até {new Date(atual.valido_ate).toLocaleDateString("pt-BR")} às{" "}
                {new Date(atual.valido_ate).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                · <span className="num">{atual.usos}</span> {atual.usos === 1 ? "envio" : "envios"}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <PillButton variante="outline" onClick={() => imprimir(atual)}>
                <Printer className="h-4 w-4" aria-hidden /> Imprimir
              </PillButton>
              <PillButton variante="outline" onClick={() => copiar(linkDoCodigo(atual.codigo))}>
                <Copy className="h-4 w-4" aria-hidden /> {copiado ? "Copiado" : "Copiar link"}
              </PillButton>
            </div>
          </div>
        ) : null}

        {lista.length > 1 ? (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-jt-muted">Códigos valendo agora</p>
            <ul className="divide-y divide-jt-line rounded-xl border border-jt-line">
              {lista.map((c) => (
                <li key={c.codigo} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <button
                    type="button"
                    onClick={() => setSelecionado(c.codigo)}
                    className="min-w-0 flex-1 truncate text-left hover:underline"
                  >
                    {c.rotulo}
                  </button>
                  <span className="num text-xs text-jt-muted">{c.usos}</span>
                  <button
                    type="button"
                    onClick={() => encerrar.mutate(c.codigo)}
                    className="text-xs text-jt-coral hover:underline"
                  >
                    Encerrar
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : atual ? (
          <button
            type="button"
            onClick={() => encerrar.mutate(atual.codigo)}
            className="self-start text-xs text-jt-coral hover:underline"
          >
            Encerrar este código agora
          </button>
        ) : null}

        <form
          className="space-y-3 rounded-xl border border-jt-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setErro("");
            gerar.mutate();
          }}
        >
          <p className="text-sm font-medium">{atual ? "Gerar outro código" : "Gerar o código"}</p>
          <label className="block space-y-1 text-sm">
            <span className="text-jt-muted">Nome do culto</span>
            <TextInput value={rotulo} maxLength={80} onValueChange={setRotulo} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-sm">
              <span className="text-jt-muted">Congregação</span>
              <SelectCampo
                opcoes={[
                  { valor: "", rotulo: "Sem congregação" },
                  ...congregacoes.map((c) => ({ valor: c.id, rotulo: c.nome })),
                ]}
                valor={congregacao}
                onValueChange={setCongregacao}
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="text-jt-muted">Vale por</span>
              <SelectCampo opcoes={VALIDADES} valor={horas} onValueChange={setHoras} />
            </label>
          </div>
          {erro ? <p className="text-sm text-jt-coral">{erro}</p> : null}
          <PillButton type="submit" disabled={gerar.isPending || rotulo.trim().length === 0}>
            {gerar.isPending ? "Gerando…" : "Gerar QR code"}
          </PillButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
