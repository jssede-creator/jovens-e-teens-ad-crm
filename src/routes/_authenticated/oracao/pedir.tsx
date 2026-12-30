import { createFileRoute } from "@tanstack/react-router";
import { EyeOff, HandHeart, Lock, Send, Users } from "lucide-react";
import { useState } from "react";

import { PillButton } from "@/components/cadastro/ui";
import { Bloco, PageHeader, VazioBloco } from "@/components/crm/pagina";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { mensagemErro } from "@/lib/formato";
import {
  AVISO_MIGRACAO_ORACAO,
  CATEGORIAS_ORACAO,
  haQuanto,
  STATUS_PEDIDO,
  useAtualizarPedido,
  useExcluirPedido,
  useMeusPedidos,
  usePedirOracao,
  VISIBILIDADES,
  type MeuPedido,
  type Visibilidade,
} from "@/lib/oracao";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/oracao/pedir")({
  head: () => ({
    meta: [
      { title: "Pedir oração — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Peça oração à liderança ou à equipe de intercessão." },
      { property: "og:title", content: "Pedir oração — AD CRM" },
      {
        property: "og:description",
        content: "Peça oração à liderança ou à equipe de intercessão.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PedirOracao,
});

const LIMITE_TEXTO = 2000;

function PedirOracao() {
  const meus = useMeusPedidos();
  const pedir = usePedirOracao();
  const [categoria, setCategoria] = useState<string>("Outro");
  const [texto, setTexto] = useState("");
  const [visibilidade, setVisibilidade] = useState<Visibilidade>("intercessao");
  const [anonimo, setAnonimo] = useState(false);
  const [erro, setErro] = useState("");
  const [enviado, setEnviado] = useState(false);

  if (meus.data === null) {
    return (
      <>
        <PageHeader titulo="Pedir oração" />
        <VazioBloco>{AVISO_MIGRACAO_ORACAO}</VazioBloco>
      </>
    );
  }

  const enviar = () => {
    if (texto.trim().length < 3) {
      setErro("Escreva seu pedido.");
      return;
    }
    pedir.mutate(
      { categoria, texto: texto.trim(), visibilidade, anonimo },
      {
        onSuccess: () => {
          setTexto("");
          setAnonimo(false);
          setErro("");
          setEnviado(true);
        },
        onError: (e) => setErro(mensagemErro(e)),
      },
    );
  };

  const pedidos = meus.data ?? [];

  return (
    <>
      <PageHeader
        titulo="Pedir oração"
        descricao="Conte pelo que você quer que orem. Você escolhe quem vê o seu pedido."
      />

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1fr]">
        <Bloco titulo="Novo pedido">
          {enviado ? (
            <div className="mb-4 flex items-start gap-3 rounded-xl bg-jt-success/10 p-3 text-sm text-jt-text">
              <HandHeart className="mt-0.5 h-5 w-5 shrink-0 text-jt-success" aria-hidden />
              <p>
                Pedido enviado. Você acompanha em “Meus pedidos” quantas pessoas estão orando por
                você.
                <button
                  type="button"
                  onClick={() => setEnviado(false)}
                  className="ml-1 font-medium text-jt-blue hover:underline"
                >
                  Fazer outro pedido
                </button>
              </p>
            </div>
          ) : null}

          <div className={cn("space-y-4", enviado && "hidden")}>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-jt-text">Assunto</legend>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIAS_ORACAO.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={categoria === c}
                    onClick={() => setCategoria(c)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs transition",
                      categoria === c
                        ? "border-jt-blue bg-jt-blue text-white"
                        : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="pedido-texto"
                className="mb-1.5 block text-sm font-medium text-jt-text"
              >
                Seu pedido
              </label>
              <Textarea
                id="pedido-texto"
                value={texto}
                maxLength={LIMITE_TEXTO}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Escreva com suas palavras. Pode ser curto."
                className="min-h-32 border-jt-line bg-jt-panel"
              />
              <p className="num mt-1 text-right text-[11px] text-jt-muted">
                {texto.length}/{LIMITE_TEXTO}
              </p>
            </div>

            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-jt-text">Quem vai ver</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(VISIBILIDADES) as Visibilidade[]).map((v) => {
                  const Icone = v === "lideranca" ? Lock : Users;
                  return (
                    <label
                      key={v}
                      className={cn(
                        "flex cursor-pointer gap-2.5 rounded-xl border p-3 transition",
                        visibilidade === v
                          ? "border-jt-blue bg-jt-blue/5"
                          : "border-jt-line hover:bg-jt-panel-2",
                      )}
                    >
                      <input
                        type="radio"
                        name="visibilidade"
                        className="mt-1"
                        checked={visibilidade === v}
                        onChange={() => setVisibilidade(v)}
                      />
                      <span>
                        <span className="flex items-center gap-1.5 text-sm font-medium text-jt-text">
                          <Icone className="h-4 w-4" aria-hidden />
                          {VISIBILIDADES[v].rotulo}
                        </span>
                        <span className="mt-0.5 block text-xs text-jt-muted">
                          {VISIBILIDADES[v].descricao}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {visibilidade === "intercessao" ? (
              <label className="flex items-start gap-2 text-sm text-jt-text">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={anonimo}
                  onChange={(e) => setAnonimo(e.target.checked)}
                />
                <span>
                  Não mostrar meu nome para a equipe de intercessão
                  <span className="block text-xs text-jt-muted">
                    A liderança pastoral continua vendo quem pediu, para poder cuidar de você.
                  </span>
                </span>
              </label>
            ) : null}

            {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}

            <PillButton
              className="h-11 w-full sm:w-auto sm:px-6"
              disabled={pedir.isPending}
              onClick={enviar}
            >
              <Send className="h-4 w-4" aria-hidden /> Enviar pedido
            </PillButton>
          </div>
        </Bloco>

        <Bloco titulo="Meus pedidos" descricao="Só você vê esta lista.">
          {meus.isLoading ? (
            <VazioBloco>Carregando…</VazioBloco>
          ) : pedidos.length === 0 ? (
            <VazioBloco>Você ainda não fez nenhum pedido.</VazioBloco>
          ) : (
            <ul className="space-y-3">
              {pedidos.map((p) => (
                <MeuPedidoItem key={p.id} pedido={p} />
              ))}
            </ul>
          )}
        </Bloco>
      </div>
    </>
  );
}

function MeuPedidoItem({ pedido }: { pedido: MeuPedido }) {
  const atualizar = useAtualizarPedido();
  const excluir = useExcluirPedido();
  const [respondendo, setRespondendo] = useState(false);
  const [testemunho, setTestemunho] = useState("");
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState("");
  const aoErrar = { onError: (e: unknown) => setErro(mensagemErro(e)) };

  return (
    <li className="rounded-xl border border-jt-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[11px] font-medium",
            STATUS_PEDIDO[pedido.status].classe,
          )}
        >
          {STATUS_PEDIDO[pedido.status].rotulo}
        </span>
        <span className="text-xs text-jt-muted">
          {pedido.categoria} · {haQuanto(pedido.created_at)}
        </span>
        <span className="ml-auto inline-flex items-center gap-1 text-xs text-jt-muted">
          {pedido.visibilidade === "lideranca" ? (
            <>
              <Lock className="h-3.5 w-3.5" aria-hidden /> Só liderança
            </>
          ) : pedido.anonimo ? (
            <>
              <EyeOff className="h-3.5 w-3.5" aria-hidden /> Intercessão, anônimo
            </>
          ) : (
            <>
              <Users className="h-3.5 w-3.5" aria-hidden /> Intercessão
            </>
          )}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm text-jt-text">{pedido.texto}</p>
      {pedido.testemunho ? (
        <p className="mt-2 rounded-lg bg-jt-success/10 px-2.5 py-1.5 text-xs text-jt-text">
          Testemunho: {pedido.testemunho}
        </p>
      ) : null}
      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-jt-text">
        <HandHeart className="h-4 w-4 text-jt-gold" aria-hidden />
        {pedido.orando === 0
          ? "Ainda ninguém marcou que está orando"
          : pedido.orando === 1
            ? "1 pessoa está orando por você"
            : `${pedido.orando} pessoas estão orando por você`}
      </p>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {pedido.status === "aberto" ? (
          <>
            <button
              type="button"
              onClick={() => {
                setTestemunho("");
                setRespondendo(true);
              }}
              className="text-xs font-medium text-jt-success hover:underline"
            >
              Deus respondeu
            </button>
            <button
              type="button"
              disabled={atualizar.isPending}
              onClick={() => atualizar.mutate({ id: pedido.id, status: "encerrado" }, aoErrar)}
              className="text-xs font-medium text-jt-muted hover:underline"
            >
              Encerrar
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={atualizar.isPending}
            onClick={() => atualizar.mutate({ id: pedido.id, status: "aberto" }, aoErrar)}
            className="text-xs font-medium text-jt-gold hover:underline"
          >
            Reabrir
          </button>
        )}
        <button
          type="button"
          onClick={() => setApagando(true)}
          className="text-xs font-medium text-jt-coral hover:underline"
        >
          Excluir
        </button>
      </div>
      {erro ? <p className="mt-1 text-xs text-jt-coral">{erro}</p> : null}

      <Dialog open={respondendo} onOpenChange={setRespondendo}>
        <DialogContent className="border-jt-line bg-jt-panel text-jt-text sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Deus respondeu!</DialogTitle>
            <DialogDescription className="text-jt-muted">
              Quer contar o que aconteceu? O testemunho aparece para quem acompanha o seu pedido
              (opcional).
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={testemunho}
            maxLength={LIMITE_TEXTO}
            onChange={(e) => setTestemunho(e.target.value)}
            placeholder="Ex.: Fiz a cirurgia e correu tudo bem. Obrigado pelas orações!"
            className="min-h-24 border-jt-line bg-jt-panel"
            aria-label="Testemunho"
          />
          <DialogFooter>
            <PillButton variante="ghost" onClick={() => setRespondendo(false)}>
              Cancelar
            </PillButton>
            <PillButton
              disabled={atualizar.isPending}
              onClick={() =>
                atualizar.mutate(
                  { id: pedido.id, status: "respondido", testemunho },
                  { ...aoErrar, onSuccess: () => setRespondendo(false) },
                )
              }
            >
              Marcar como respondido
            </PillButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={apagando} onOpenChange={setApagando}>
        <AlertDialogContent className="border-jt-line bg-jt-panel text-jt-text">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir este pedido?</AlertDialogTitle>
            <AlertDialogDescription className="text-jt-muted">
              O pedido some para você e para quem estava orando. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-jt-line bg-transparent text-jt-text hover:bg-jt-panel-2">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={excluir.isPending}
              onClick={(e) => {
                e.preventDefault();
                excluir.mutate(pedido.id, { ...aoErrar, onSuccess: () => setApagando(false) });
              }}
              className="bg-jt-coral text-white hover:brightness-110"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
