import { useEffect, useState } from "react";

/**
 * App instalável (PWA). O service worker só é registrado no site publicado:
 * no editor do Lovable e no `npm run dev` ele atrapalharia a atualização das
 * telas.
 */
export function registrarServiceWorker() {
  if (!import.meta.env.PROD) return;
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  // Pré-visualização dentro de iframe (editor do Lovable): não registra.
  if (window.self !== window.top) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {
    // Sem service worker o CRM funciona igual, só não fica instalável.
  });
}

/** Evento que o Chrome/Edge/Android dispara quando o app pode ser instalado. */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type PlataformaInstalacao =
  | "instalado" // já aberto como app
  | "prompt" // Chrome/Edge/Android: dá para instalar com um botão
  | "ios" // iPhone/iPad no Safari: instruções de "Adicionar à Tela de Início"
  | "ios-outro-navegador" // iPhone fora do Safari: precisa abrir no Safari (ou Chrome 16.4+)
  | "manual"; // outros: instruções pelo menu do navegador

function estaInstalado() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function ehIOS() {
  const ua = navigator.userAgent;
  return (
    /iPhone|iPad|iPod/.test(ua) ||
    // iPad com iPadOS se apresenta como Mac.
    (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

function ehSafari() {
  const ua = navigator.userAgent;
  return /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
}

// O evento pode chegar antes de qualquer tela montar: guardamos aqui.
let promptGuardado: BeforeInstallPromptEvent | null = null;
const ouvintes = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    promptGuardado = e as BeforeInstallPromptEvent;
    ouvintes.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    promptGuardado = null;
    ouvintes.forEach((f) => f());
  });
}

/** Como este aparelho pode instalar o app, e a ação de instalar quando houver. */
export function useInstalacaoApp() {
  const [plataforma, setPlataforma] = useState<PlataformaInstalacao | null>(null);

  useEffect(() => {
    const avaliar = () => {
      if (estaInstalado()) return setPlataforma("instalado");
      if (promptGuardado) return setPlataforma("prompt");
      if (ehIOS()) return setPlataforma(ehSafari() ? "ios" : "ios-outro-navegador");
      setPlataforma("manual");
    };
    avaliar();
    ouvintes.add(avaliar);
    return () => {
      ouvintes.delete(avaliar);
    };
  }, []);

  const instalar = async () => {
    if (!promptGuardado) return false;
    await promptGuardado.prompt();
    const { outcome } = await promptGuardado.userChoice;
    promptGuardado = null;
    ouvintes.forEach((f) => f());
    return outcome === "accepted";
  };

  return { plataforma, instalar };
}

const CHAVE_DISPENSADO = "jt-instalar-app-dispensado";

export function avisoInstalacaoDispensado() {
  try {
    return localStorage.getItem(CHAVE_DISPENSADO) === "1";
  } catch {
    return false;
  }
}

export function dispensarAvisoInstalacao() {
  try {
    localStorage.setItem(CHAVE_DISPENSADO, "1");
  } catch {
    // Navegação privada: o aviso volta na próxima visita.
  }
}
