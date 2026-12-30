import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";

import { PillButton } from "@/components/cadastro/ui";
import {
  CamposVisitante,
  validarVisitante,
  VISITANTE_VAZIO,
  type DadosVisitante,
} from "@/components/crm/visitante-campos";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/formato";

/**
 * Formulário público do QR code do culto. Não precisa de conta: grava por
 * uma função do banco que confere se o código ainda vale.
 */
export const Route = createFileRoute("/visita/$codigo")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Seja bem-vindo — Jovens e Teens AD" },
      { name: "description", content: "Deixe seu contato para a gente te receber melhor." },
      { property: "og:title", content: "Seja bem-vindo — Jovens e Teens AD" },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VisitaPublica,
});

function VisitaPublica() {
  const { codigo } = Route.useParams();
  const info = useQuery({
    queryKey: ["visita-formulario", codigo],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("visita_formulario", { _codigo: codigo });
      if (error) throw error;
      return data?.[0] ?? null;
    },
    retry: 1,
  });
  const [dados, setDados] = useState<DadosVisitante>(VISITANTE_VAZIO);
  const [lgpd, setLgpd] = useState(false);
  const [site, setSite] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro("");
    const problema = validarVisitante(dados, true);
    if (problema) return setErro(problema);
    if (!lgpd) return setErro("Para enviar, autorize o uso dos seus dados.");
    setEnviando(true);
    try {
      const { data, error } = await supabase.rpc("visita_registrar", {
        _codigo: codigo,
        _nome: dados.nome,
        _telefone: dados.telefone,
        _faixa: dados.faixa,
        _como: dados.como,
        _quer_contato: dados.querContato,
        _lgpd: lgpd,
        _resp_nome: dados.respNome,
        _resp_tel: dados.respTel,
        _site: site,
      });
      if (error) throw error;
      setResultado(data ?? "novo");
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  };

  const primeiroNome = dados.nome.trim().split(/\s+/)[0] ?? "";

  return (
    <div className="min-h-dvh bg-jt-bg-top px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-jt-blue text-xs font-semibold text-white">
            AD
          </span>
          <div className="leading-tight">
            <p className="font-display text-base text-jt-text">Jovens e Teens AD</p>
            <p className="text-[11px] text-jt-muted">
              {info.data?.rotulo ?? "Culto"}
              {info.data?.congregacao ? ` em ${info.data.congregacao}` : ""}
            </p>
          </div>
        </div>

        {info.isLoading ? (
          <p className="text-sm text-jt-muted">Carregando…</p>
        ) : !info.data || !info.data.valido ? (
          <section className="rounded-[20px] border border-jt-line bg-jt-panel p-6">
            <h1 className="font-display text-2xl text-jt-text">Este QR code não vale mais</h1>
            <p className="mt-2 text-sm text-jt-muted">
              Cada culto tem o seu QR code. Peça o de hoje na recepção, ou fale com alguém da
              equipe: a gente anota seu contato na hora.
            </p>
          </section>
        ) : resultado ? (
          <section className="rounded-[20px] border border-jt-line bg-jt-panel p-6 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-jt-success" aria-hidden />
            <h1 className="mt-3 font-display text-2xl text-jt-text">
              {resultado === "novo"
                ? `Que bom ter você aqui${primeiroNome ? `, ${primeiroNome}` : ""}!`
                : `Que bom te ver de novo${primeiroNome ? `, ${primeiroNome}` : ""}!`}
            </h1>
            <p className="mt-2 text-sm text-jt-muted">
              {resultado === "novo"
                ? dados.querContato
                  ? "Recebemos seu contato. Alguém da equipe vai te mandar uma mensagem nos próximos dias."
                  : "Recebemos seu contato. Aproveite o culto!"
                : resultado === "voltou"
                  ? "Registramos mais uma visita sua. Aproveite o culto!"
                  : "Seu contato já estava registrado hoje. Aproveite o culto!"}
            </p>
          </section>
        ) : (
          <section className="rounded-[20px] border border-jt-line bg-jt-panel p-5 sm:p-6">
            <h1 className="font-display text-2xl text-jt-text">Seja bem-vindo!</h1>
            <p className="mt-1 text-sm text-jt-muted">
              Deixe seu contato para a gente te conhecer melhor. Leva menos de um minuto.
            </p>

            <form onSubmit={enviar} className="mt-5 space-y-5" noValidate>
              <CamposVisitante
                dados={dados}
                onChange={setDados}
                telefoneObrigatorio
                falandoComVisitante
              />

              {/* Campo escondido: robôs preenchem, pessoas não veem. */}
              <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Site
                  <input
                    tabIndex={-1}
                    autoComplete="off"
                    value={site}
                    onChange={(e) => setSite(e.target.value)}
                  />
                </label>
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-jt-line p-3 text-sm text-jt-text">
                <input
                  type="checkbox"
                  checked={lgpd}
                  onChange={(e) => setLgpd(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-jt-blue"
                />
                <span>
                  Autorizo o ministério Jovens e Teens AD a guardar estes dados para entrar em
                  contato comigo, conforme a LGPD. Posso pedir para apagar quando quiser.
                </span>
              </label>

              {erro ? (
                <p role="alert" className="text-sm text-jt-coral">
                  {erro}
                </p>
              ) : null}

              <PillButton type="submit" className="w-full" disabled={enviando}>
                {enviando ? "Enviando…" : "Enviar"}
              </PillButton>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
