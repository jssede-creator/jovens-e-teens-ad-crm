import { Download, MoreVertical, Share, SquarePlus, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { PillButton } from "@/components/cadastro/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  avisoInstalacaoDispensado,
  dispensarAvisoInstalacao,
  useInstalacaoApp,
  type PlataformaInstalacao,
} from "@/lib/pwa";

function Passo({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-jt-panel-2 text-xs font-semibold text-jt-text">
        {n}
      </span>
      <span className="pt-0.5 text-sm text-jt-text">{children}</span>
    </li>
  );
}

const icone = "mx-0.5 inline h-4 w-4 align-[-3px]";

function Instrucoes({ plataforma }: { plataforma: PlataformaInstalacao }) {
  if (plataforma === "ios" || plataforma === "ios-outro-navegador") {
    return (
      <ol className="space-y-3">
        {plataforma === "ios-outro-navegador" ? (
          <li className="rounded-lg bg-jt-panel-2 px-3 py-2 text-xs text-jt-muted">
            Funciona melhor pelo <strong>Safari</strong>. Se os passos abaixo não aparecerem no seu
            navegador, abra este mesmo endereço no Safari.
          </li>
        ) : null}
        <Passo n={1}>
          Toque em <strong>Compartilhar</strong>
          <Share className={icone} aria-hidden /> (na barra de baixo ou no topo da tela).
        </Passo>
        <Passo n={2}>
          Role a lista e toque em <strong>Adicionar à Tela de Início</strong>
          <SquarePlus className={icone} aria-hidden />.
        </Passo>
        <Passo n={3}>
          Toque em <strong>Adicionar</strong>. O ícone do CRM aparece na tela de início, como
          qualquer app.
        </Passo>
      </ol>
    );
  }
  return (
    <ol className="space-y-3">
      <Passo n={1}>
        Abra o menu do navegador
        <MoreVertical className={icone} aria-hidden /> (os três pontos).
      </Passo>
      <Passo n={2}>
        Toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>. No
        computador, procure também o ícone de instalar
        <Download className={icone} aria-hidden /> na barra de endereço.
      </Passo>
      <Passo n={3}>Confirme. O CRM passa a abrir em janela própria, com ícone.</Passo>
    </ol>
  );
}

export function InstalarAppDialog({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const { plataforma, instalar } = useInstalacaoApp();
  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="border-jt-line bg-jt-panel text-jt-text sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">Instalar o CRM no celular</DialogTitle>
          <DialogDescription className="text-jt-muted">
            O CRM vira um ícone na tela de início e abre em tela cheia, sem a barra do navegador.
            Não ocupa espaço e se atualiza sozinho.
          </DialogDescription>
        </DialogHeader>
        {plataforma === "instalado" ? (
          <p className="text-sm text-jt-text">Você já está usando o CRM como app neste aparelho.</p>
        ) : plataforma === "prompt" ? (
          <PillButton
            className="h-11 w-full"
            onClick={async () => {
              if (await instalar()) onFechar();
            }}
          >
            <Download className="h-4 w-4" aria-hidden /> Instalar agora
          </PillButton>
        ) : plataforma ? (
          <Instrucoes plataforma={plataforma} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Aviso na tela inicial, para quem ainda não instalou. Some ao dispensar. */
export function InstalarAppAviso() {
  const { plataforma } = useInstalacaoApp();
  const [dispensado, setDispensado] = useState(avisoInstalacaoDispensado);
  const [aberto, setAberto] = useState(false);

  if (!plataforma || plataforma === "instalado" || dispensado) return null;
  // No computador sem botão de instalar o aviso só atrapalha.
  if (plataforma === "manual" && !window.matchMedia("(pointer: coarse)").matches) return null;

  return (
    <>
      <div className="flex items-center gap-3 rounded-[20px] border border-jt-line bg-jt-panel p-3.5">
        <img
          src="/icons/icon-192.png"
          alt=""
          className="h-10 w-10 shrink-0 rounded-xl border border-jt-line"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-jt-text">Use o CRM como app</p>
          <p className="text-xs text-jt-muted">
            Ícone na tela de início e tela cheia, sem baixar nada da loja.
          </p>
        </div>
        <PillButton className="h-9 shrink-0 px-4 text-[13px]" onClick={() => setAberto(true)}>
          Instalar
        </PillButton>
        <button
          type="button"
          aria-label="Dispensar o aviso de instalação"
          onClick={() => {
            dispensarAvisoInstalacao();
            setDispensado(true);
          }}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-jt-muted hover:bg-jt-panel-2 hover:text-jt-text"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <InstalarAppDialog aberto={aberto} onFechar={() => setAberto(false)} />
    </>
  );
}
