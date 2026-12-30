import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Camera,
  CheckCircle2,
  Church,
  Download,
  MailPlus,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { Fragment, useMemo, useRef, useState } from "react";
import { useColunasVisiveis, usePreferencia, usePreferenciaSet } from "@/lib/preferencias";

import { Field, PillButton, TextInput } from "@/components/cadastro/ui";
import { DataCampo, SelectCampo } from "@/components/crm/campos";
import {
  AnotacoesPainel,
  DocumentosPainel,
  MinisterioCampos,
  useAnotacoes,
  useDocumentos,
} from "@/components/crm/membro-ficha";
import { AvatarFoto, PageHeader } from "@/components/crm/pagina";
import {
  ColumnsMenu,
  EmptyRow,
  FilterMenu,
  GroupHeaderRow,
  GroupToggleButton,
  SortableHead,
  TablePagination,
  TableSearch,
  TableShell,
  TableToolbar,
  TableToolbarActions,
  ToolbarIconButton,
} from "@/components/crm/tabela";
import { Carregando, SemPermissao } from "@/components/sem-permissao";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAcesso } from "@/hooks/use-acesso";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { registrarAuditoria } from "@/lib/auditoria";
import { convidarPessoa } from "@/lib/convite.functions";
import { idadeEm, iniciais } from "@/lib/ebd";
import { dataCurta, dataParaBR, dataParaISO, mensagemErro, semMascara } from "@/lib/formato";
import {
  caminhoFotoMembro,
  enviarFoto,
  mensagemErroFoto,
  removerFotoArquivo,
  useFotosMembros,
} from "@/lib/fotos";
import {
  MINISTERIO_VAZIO,
  carregarMinisterio,
  limparArquivosDoMembro,
  ministerioVazio,
  rotuloCargo,
  salvarMinisterio,
  tabelaAusente,
  type Ministerio,
} from "@/lib/membros";
import { podeVer } from "@/lib/nav";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/membros/lista")({
  head: () => ({
    meta: [
      { title: "Lista de membros — AD CRM | Jovens e Teens AD" },
      { name: "description", content: "Todos os membros cadastrados." },
      { property: "og:title", content: "Lista de membros — AD CRM" },
      { property: "og:description", content: "Todos os membros cadastrados." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MembrosLista,
});

type Membro = {
  id: string;
  userId: string | null;
  nome: string;
  congregacaoId: string;
  congregacao: string;
  completo: boolean;
  nascimento: string;
  cpf: string;
  rg: string;
  telefone: string;
  email: string;
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  pontoReferencia: string;
  cidade: string;
  cep: string;
  cadastro: string;
};

type ColunaKey =
  | "congregacao"
  | "cargo"
  | "status"
  | "nascimento"
  | "cpf"
  | "telefone"
  | "email"
  | "cidade"
  | "cadastro";

const COLUNAS_TABELA = [
  { chave: "congregacao", rotulo: "Congregação" },
  { chave: "cargo", rotulo: "Cargo" },
  { chave: "status", rotulo: "Status" },
  { chave: "nascimento", rotulo: "Nascimento" },
  { chave: "cpf", rotulo: "CPF" },
  { chave: "telefone", rotulo: "Telefone" },
  { chave: "email", rotulo: "E-mail" },
  { chave: "cidade", rotulo: "Cidade" },
  { chave: "cadastro", rotulo: "Cadastro" },
] as const satisfies readonly { chave: ColunaKey; rotulo: string }[];

type OrdemKey = "nome" | "congregacao" | "nascimento" | "cidade" | "cadastro";

const CABECALHO_CSV =
  "nome_completo;data_nascimento;cpf;rg;telefone;email;congregacao;endereco;numero;cidade;cep";

const EXEMPLO_CSV =
  "Maria de Souza;12/03/2005;123.456.789-00;12.345.678-9;(15) 99999-0000;maria@email.com;AD Sede;Rua A;10;Sorocaba;18043-090";

function alternarNoSet<T>(conjunto: Set<T>, valor: T, marcado: boolean) {
  const proximo = new Set(conjunto);
  if (marcado) proximo.add(valor);
  else proximo.delete(valor);
  return proximo;
}

function MembroRow({
  linha,
  fotoUrl,
  cargo,
  colunas,
  podeGerenciar,
  podeExcluir,
  convidando,
  onEditar,
  onConvidar,
  onExcluir,
}: {
  linha: Membro;
  fotoUrl: string | null;
  cargo: string | null;
  colunas: Set<ColunaKey>;
  podeGerenciar: boolean;
  podeExcluir: boolean;
  convidando: boolean;
  onEditar: (m: Membro) => void;
  onConvidar: (m: Membro) => void;
  onExcluir: (m: Membro) => void;
}) {
  const idade = idadeEm(linha.nascimento);
  const identificacao = (
    <>
      <AvatarFoto url={fotoUrl} nome={linha.nome} iniciais={iniciais(linha.nome)} />
      <span className="font-medium text-jt-text">{linha.nome}</span>
    </>
  );
  return (
    <TableRow className="border-jt-line hover:bg-jt-panel-2">
      <TableCell>
        {podeGerenciar ? (
          <button
            type="button"
            title="Abrir cadastro"
            onClick={() => onEditar(linha)}
            className="flex items-center gap-2.5 rounded-md text-left hover:underline"
          >
            {identificacao}
          </button>
        ) : (
          <div className="flex items-center gap-2.5">{identificacao}</div>
        )}
      </TableCell>

      {colunas.has("congregacao") ? (
        <TableCell>
          <Badge variant="outline" className="gap-1.5 border-jt-line font-normal text-jt-text">
            <Church className="h-3 w-3 text-jt-muted" aria-hidden />
            {linha.congregacao}
          </Badge>
        </TableCell>
      ) : null}

      {colunas.has("cargo") ? (
        <TableCell className="whitespace-nowrap">
          {cargo ? (
            <span className="text-sm text-jt-text">{rotuloCargo(cargo)}</span>
          ) : (
            <span className="text-jt-muted">—</span>
          )}
        </TableCell>
      ) : null}

      {colunas.has("status") ? (
        <TableCell>
          <Badge
            variant="outline"
            className={cn(
              "border-jt-line font-normal",
              linha.completo ? "text-jt-success" : "text-jt-muted",
            )}
          >
            {linha.completo ? "Completo" : "Básico"}
          </Badge>
        </TableCell>
      ) : null}

      {colunas.has("nascimento") ? (
        <TableCell className="num whitespace-nowrap text-jt-text">
          {dataCurta(linha.nascimento)}
          {idade != null ? <span className="text-jt-muted"> · {idade}a</span> : null}
        </TableCell>
      ) : null}

      {colunas.has("cpf") ? (
        <TableCell className="num whitespace-nowrap text-jt-muted">{linha.cpf}</TableCell>
      ) : null}

      {colunas.has("telefone") ? (
        <TableCell className="num whitespace-nowrap text-jt-muted">{linha.telefone}</TableCell>
      ) : null}

      {colunas.has("email") ? (
        <TableCell className="whitespace-nowrap text-jt-muted">{linha.email}</TableCell>
      ) : null}

      {colunas.has("cidade") ? (
        <TableCell className="whitespace-nowrap text-jt-muted">{linha.cidade}</TableCell>
      ) : null}

      {colunas.has("cadastro") ? (
        <TableCell className="num whitespace-nowrap text-jt-muted">
          {dataParaBR(linha.cadastro.slice(0, 10))}
        </TableCell>
      ) : null}

      <TableCell>
        {!podeGerenciar ? (
          <span className="text-jt-muted">—</span>
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={`Editar ${linha.nome}`}
              title="Editar cadastro"
              onClick={() => onEditar(linha)}
              className="grid h-7 w-7 place-items-center rounded-full text-jt-muted transition hover:bg-jt-panel-2 hover:text-jt-text"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
            </button>
            {linha.userId ? (
              <span
                title="Já tem acesso ao CRM"
                className="grid h-7 w-7 place-items-center rounded-full text-jt-success"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              </span>
            ) : (
              <button
                type="button"
                disabled={convidando}
                aria-label={`Enviar convite para ${linha.nome}`}
                title="Enviar convite de acesso ao CRM"
                onClick={() => onConvidar(linha)}
                className="grid h-7 w-7 place-items-center rounded-full text-jt-muted transition hover:bg-jt-panel-2 hover:text-jt-blue disabled:opacity-40"
              >
                <MailPlus className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
            {podeExcluir ? (
              <button
                type="button"
                aria-label={`Excluir ${linha.nome}`}
                title="Excluir membro"
                onClick={() => onExcluir(linha)}
                className="grid h-7 w-7 place-items-center rounded-full text-jt-muted transition hover:bg-jt-coral/10 hover:text-jt-coral"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}

const FORM_MEMBRO = {
  nome_completo: "",
  data_nascimento: "",
  cpf: "",
  rg: "",
  telefone: "",
  email: "",
  congregacao_id: "",
  endereco: "",
  numero: "",
  complemento: "",
  bairro: "",
  ponto_referencia: "",
  cidade: "",
  cep: "",
};
type FormMembro = typeof FORM_MEMBRO;

type AbaFicha = "dados" | "ministerio" | "anotacoes" | "documentos";

function MembroDialog({
  aberto,
  onOpenChange,
  editando,
  congregacoes,
  onSalvar,
  salvando,
  erro,
  fotoUrl,
  onTrocarFoto,
  onRemoverFoto,
  enviandoFoto,
  avisoFoto,
  podeGerenciar,
  podeVerAnotacoes,
  isAdmin,
  usuarioId,
  onExcluir,
}: {
  aberto: boolean;
  onOpenChange: (v: boolean) => void;
  editando: Membro | null;
  congregacoes: { id: string; nome: string }[];
  onSalvar: (form: FormMembro, lgpd: boolean, ministerio: Ministerio | null) => void;
  salvando: boolean;
  erro: string;
  fotoUrl: string | null;
  onTrocarFoto: (file: File) => void;
  onRemoverFoto: () => void;
  enviandoFoto: boolean;
  avisoFoto: string;
  podeGerenciar: boolean;
  /** Permissão "Ver anotações pastorais": a aba Anotações só existe com ela. */
  podeVerAnotacoes: boolean;
  isAdmin: boolean;
  usuarioId: string | null;
  onExcluir: (m: Membro) => void;
}) {
  const inputFoto = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormMembro>(FORM_MEMBRO);
  const [lgpd, setLgpd] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);
  const [aba, setAba] = useState<AbaFicha>("dados");
  const [ministerio, setMinisterio] = useState<Ministerio>(MINISTERIO_VAZIO);
  const [ministerioMexido, setMinisterioMexido] = useState(false);
  const [ministerioCarregado, setMinisterioCarregado] = useState<string | null>(null);

  const chave = aberto ? (editando?.id ?? "novo") : null;
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setErros({});
    setAba("dados");
    setMinisterio(MINISTERIO_VAZIO);
    setMinisterioMexido(false);
    setMinisterioCarregado(null);
    // Em edição o aceite já foi dado quando o cadastro entrou.
    setLgpd(Boolean(editando));
    setForm(
      editando
        ? {
            nome_completo: editando.nome,
            data_nascimento: editando.nascimento,
            cpf: editando.cpf,
            rg: editando.rg,
            telefone: editando.telefone,
            email: editando.email,
            congregacao_id: editando.congregacaoId,
            endereco: editando.endereco,
            numero: editando.numero,
            complemento: editando.complemento,
            bairro: editando.bairro,
            ponto_referencia: editando.pontoReferencia,
            cidade: editando.cidade,
            cep: editando.cep,
          }
        : FORM_MEMBRO,
    );
  }

  const consultaMinisterio = useQuery({
    queryKey: ["membro-ministerio", editando?.id ?? ""],
    enabled: aberto && Boolean(editando),
    queryFn: () => carregarMinisterio(editando!.id),
  });
  // Preenche o formulário ministerial uma vez por membro aberto.
  if (editando && consultaMinisterio.data && ministerioCarregado !== editando.id) {
    setMinisterioCarregado(editando.id);
    setMinisterio(consultaMinisterio.data);
  }
  const ministerioIndisponivel = Boolean(editando) && consultaMinisterio.data === null;

  const anotacoes = useAnotacoes(aberto && editando && podeVerAnotacoes ? editando.id : null);
  const documentos = useDocumentos(aberto && editando ? editando.id : null);

  const campo = <K extends keyof FormMembro>(nome: K, valor: FormMembro[K]) => {
    setForm((atual) => ({ ...atual, [nome]: valor }));
    setErros((atual) => ({ ...atual, [nome]: "" }));
  };

  function enviar() {
    const novos: Record<string, string> = {};
    const obrigatorios: (keyof FormMembro)[] = [
      "nome_completo",
      "data_nascimento",
      "cpf",
      "rg",
      "telefone",
      "email",
      "endereco",
      "bairro",
      "cidade",
      "cep",
    ];
    for (const c of obrigatorios) if (!form[c].trim()) novos[c] = "Campo obrigatório.";
    if (!novos["cep"] && semMascara(form.cep).length < 8) novos["cep"] = "Informe o CEP completo.";
    if (!novos["email"] && !form.email.includes("@")) novos["email"] = "E-mail inválido.";
    setErros(novos);
    if (Object.keys(novos).length > 0) {
      setAba("dados");
      return;
    }
    onSalvar(form, lgpd, ministerioMexido && !ministerioIndisponivel ? ministerio : null);
  }

  const contagem = (n: number | undefined | null) =>
    n ? <span className="num ml-1.5 text-[11px] text-jt-muted">{n}</span> : null;
  const emAbaRelacionada = aba === "anotacoes" || aba === "documentos";
  const cargoAtual = consultaMinisterio.data?.cargo;

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90dvh] max-h-[860px] flex-col gap-0 overflow-hidden border-jt-line bg-jt-panel p-0 text-jt-text sm:max-w-3xl">
        <DialogHeader className="space-y-0 border-b border-jt-line px-6 pb-4 pt-6 text-left">
          {editando ? (
            <div className="flex items-center gap-4 pr-6">
              <div className="group relative shrink-0">
                <AvatarFoto
                  url={fotoUrl}
                  nome={editando.nome}
                  iniciais={iniciais(editando.nome)}
                  className="h-16 w-16 text-lg"
                />
                {podeGerenciar ? (
                  <button
                    type="button"
                    onClick={() => inputFoto.current?.click()}
                    disabled={enviandoFoto}
                    aria-label={fotoUrl ? "Trocar foto" : "Colocar foto"}
                    title={fotoUrl ? "Trocar foto" : "Colocar foto"}
                    className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full border-2 border-jt-panel bg-jt-blue text-white transition hover:brightness-110 disabled:opacity-60"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : null}
                <input
                  ref={inputFoto}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onTrocarFoto(file);
                    e.target.value = "";
                  }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate font-display text-xl font-semibold">
                  {editando.nome}
                </DialogTitle>
                <DialogDescription asChild>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-jt-muted">
                    <Badge
                      variant="outline"
                      className="gap-1 border-jt-line font-normal text-jt-text"
                    >
                      <Church className="h-3 w-3 text-jt-muted" aria-hidden />
                      {editando.congregacao}
                    </Badge>
                    {cargoAtual ? (
                      <Badge className="border-transparent bg-jt-gold/10 font-medium text-jt-gold hover:bg-jt-gold/10">
                        {rotuloCargo(cargoAtual)}
                      </Badge>
                    ) : null}
                    <Badge
                      variant="outline"
                      className={cn(
                        "border-jt-line font-normal",
                        editando.completo ? "text-jt-success" : "text-jt-muted",
                      )}
                    >
                      {editando.completo ? "Cadastro completo" : "Cadastro básico"}
                    </Badge>
                    {enviandoFoto ? <span>Enviando foto…</span> : null}
                    {avisoFoto ? <span className="text-jt-success">{avisoFoto}</span> : null}
                    {fotoUrl && podeGerenciar && !enviandoFoto ? (
                      <button
                        type="button"
                        onClick={onRemoverFoto}
                        className="underline-offset-2 hover:text-jt-coral hover:underline"
                      >
                        Remover foto
                      </button>
                    ) : null}
                  </div>
                </DialogDescription>
              </div>
            </div>
          ) : (
            <>
              <DialogTitle className="flex items-center gap-2 font-display text-xl font-semibold">
                <UserPlus className="h-5 w-5 text-jt-gold" aria-hidden />
                Novo membro
              </DialogTitle>
              <DialogDescription className="mt-1 text-jt-muted">
                O cadastro entra na lista na hora; a própria pessoa pode complementar os dados
                socioeconômicos depois.
              </DialogDescription>
            </>
          )}
        </DialogHeader>

        <Tabs
          value={aba}
          onValueChange={(v) => setAba(v as AbaFicha)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <TabsList className="h-auto w-full shrink-0 justify-start gap-1 overflow-x-auto rounded-none border-b border-jt-line bg-transparent px-5 py-0">
            {(
              [
                ["dados", "Dados pessoais", null],
                ["ministerio", "Vida ministerial", null],
                ...(editando
                  ? ([
                      ...(podeVerAnotacoes
                        ? ([["anotacoes", "Anotações", anotacoes.data?.length]] as const)
                        : []),
                      ["documentos", "Documentos", documentos.data?.length],
                    ] as const)
                  : []),
              ] as const
            ).map(([valor, rotulo, n]) => (
              <TabsTrigger
                key={valor}
                value={valor}
                className="relative rounded-none border-b-2 border-transparent px-3 pb-3 pt-3 text-jt-muted shadow-none data-[state=active]:border-jt-blue data-[state=active]:bg-transparent data-[state=active]:text-jt-text data-[state=active]:shadow-none"
              >
                {rotulo}
                {contagem(n)}
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 py-5">
            <TabsContent value="dados" className="mt-0 space-y-6">
              <section className="space-y-4">
                <h3 className="text-sm font-semibold text-jt-text">Identificação</h3>
                <Field label="Nome completo" obrigatorio erro={erros["nome_completo"] ?? ""}>
                  <TextInput
                    value={form.nome_completo}
                    onValueChange={(v) => campo("nome_completo", v)}
                    placeholder="Ex.: Maria de Souza"
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Nascimento" obrigatorio erro={erros["data_nascimento"] ?? ""}>
                    <DataCampo
                      valor={form.data_nascimento}
                      onValueChange={(v) => campo("data_nascimento", v)}
                      placeholder="Escolha a data"
                      anoInicial={1920}
                      anoFinal={new Date().getFullYear()}
                    />
                  </Field>
                  <Field label="Congregação">
                    <SelectCampo
                      opcoes={congregacoes.map((c) => ({ valor: c.id, rotulo: c.nome }))}
                      valor={form.congregacao_id}
                      onValueChange={(v) => campo("congregacao_id", v)}
                      placeholder="Selecione"
                    />
                  </Field>
                  <Field label="CPF" obrigatorio erro={erros["cpf"] ?? ""}>
                    <TextInput
                      mascara="cpf"
                      value={form.cpf}
                      onValueChange={(v) => campo("cpf", v)}
                      inputMode="numeric"
                    />
                  </Field>
                  <Field label="RG" obrigatorio erro={erros["rg"] ?? ""}>
                    <TextInput
                      mascara="rg"
                      value={form.rg}
                      onValueChange={(v) => campo("rg", v)}
                      inputMode="numeric"
                    />
                  </Field>
                </div>
              </section>

              <section className="space-y-4 border-t border-jt-line pt-5">
                <h3 className="text-sm font-semibold text-jt-text">Contato</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Telefone" obrigatorio erro={erros["telefone"] ?? ""}>
                    <TextInput
                      mascara="telefone"
                      value={form.telefone}
                      onValueChange={(v) => campo("telefone", v)}
                      inputMode="numeric"
                    />
                  </Field>
                  <Field label="E-mail" obrigatorio erro={erros["email"] ?? ""}>
                    <TextInput
                      type="email"
                      value={form.email}
                      onValueChange={(v) => campo("email", v)}
                      placeholder="nome@email.com"
                    />
                  </Field>
                </div>
              </section>

              <section className="space-y-4 border-t border-jt-line pt-5">
                <h3 className="text-sm font-semibold text-jt-text">Endereço</h3>
                <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                  <Field label="Endereço" obrigatorio erro={erros["endereco"] ?? ""}>
                    <TextInput value={form.endereco} onValueChange={(v) => campo("endereco", v)} />
                  </Field>
                  <Field label="Número">
                    <TextInput
                      value={form.numero}
                      onValueChange={(v) => campo("numero", v)}
                      inputMode="numeric"
                    />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Complemento" dica="Apartamento, bloco, casa dos fundos…">
                    <TextInput
                      value={form.complemento}
                      onValueChange={(v) => campo("complemento", v)}
                      placeholder="Ex.: Apto 32, bloco B"
                    />
                  </Field>
                  <Field label="Ponto de referência" dica="Ajuda a achar o endereço em visitas.">
                    <TextInput
                      value={form.ponto_referencia}
                      onValueChange={(v) => campo("ponto_referencia", v)}
                      placeholder="Ex.: em frente à praça"
                    />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Bairro" obrigatorio erro={erros["bairro"] ?? ""}>
                    <TextInput
                      value={form.bairro}
                      onValueChange={(v) => campo("bairro", v)}
                      placeholder="Ex.: Vila Augusta"
                    />
                  </Field>
                  <Field label="Cidade" obrigatorio erro={erros["cidade"] ?? ""}>
                    <TextInput value={form.cidade} onValueChange={(v) => campo("cidade", v)} />
                  </Field>
                  <Field label="CEP" obrigatorio erro={erros["cep"] ?? ""}>
                    <TextInput
                      mascara="cep"
                      value={form.cep}
                      onValueChange={(v) => campo("cep", v)}
                      inputMode="numeric"
                      placeholder="00000-000"
                    />
                  </Field>
                </div>
              </section>

              {editando ? null : (
                <label
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition",
                    lgpd
                      ? "border-jt-success/50 bg-green-50/50 dark:bg-green-950/20"
                      : "border-jt-line",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={lgpd}
                    onChange={(e) => setLgpd(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="text-jt-muted">
                    <span className="block font-medium text-jt-text">Aceite da LGPD</span>
                    Confirmo que essa pessoa autorizou o uso dos dados pelo ministério.
                  </span>
                </label>
              )}
            </TabsContent>

            <TabsContent value="ministerio" className="mt-0">
              {editando && consultaMinisterio.isLoading ? (
                <p className="py-6 text-center text-sm text-jt-muted">Carregando…</p>
              ) : (
                <MinisterioCampos
                  valor={ministerio}
                  onChange={(m) => {
                    setMinisterio(m);
                    setMinisterioMexido(true);
                  }}
                  indisponivel={ministerioIndisponivel}
                />
              )}
            </TabsContent>

            {editando ? (
              <>
                {podeVerAnotacoes ? (
                  <TabsContent value="anotacoes" className="mt-0">
                    <AnotacoesPainel
                      cadastroId={editando.id}
                      nomeMembro={editando.nome.split(" ")[0] ?? editando.nome}
                      podeEscrever={podeVerAnotacoes}
                      isAdmin={isAdmin}
                      usuarioId={usuarioId}
                    />
                  </TabsContent>
                ) : null}
                <TabsContent value="documentos" className="mt-0">
                  <DocumentosPainel
                    cadastroId={editando.id}
                    nomeMembro={editando.nome}
                    podeEnviar={podeGerenciar}
                  />
                </TabsContent>
              </>
            ) : null}
          </div>
        </Tabs>

        <DialogFooter className="shrink-0 flex-row items-center gap-2 border-t border-jt-line px-6 py-4 sm:justify-between">
          <div className="mr-auto min-w-0">
            {erro ? (
              <p className="text-xs text-jt-coral">{erro}</p>
            ) : editando && isAdmin ? (
              <button
                type="button"
                onClick={() => onExcluir(editando)}
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[13px] text-jt-coral transition hover:bg-jt-coral/10"
              >
                <Trash2 className="h-4 w-4" aria-hidden /> Excluir membro
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {emAbaRelacionada ? (
              <PillButton variante="outline" onClick={() => onOpenChange(false)}>
                Fechar
              </PillButton>
            ) : (
              <>
                <PillButton variante="ghost" onClick={() => onOpenChange(false)}>
                  Cancelar
                </PillButton>
                <PillButton onClick={enviar} disabled={salvando || !lgpd}>
                  {salvando ? "Salvando…" : editando ? "Salvar alterações" : "Cadastrar membro"}
                </PillButton>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExcluirMembroDialog({
  membro,
  onCancelar,
  onConfirmar,
  excluindo,
  erro,
}: {
  membro: Membro | null;
  onCancelar: () => void;
  onConfirmar: (m: Membro) => void;
  excluindo: boolean;
  erro: string;
}) {
  return (
    <AlertDialog open={membro !== null} onOpenChange={(v) => (!v ? onCancelar() : null)}>
      <AlertDialogContent className="border-jt-line bg-jt-panel text-jt-text">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display">Excluir {membro?.nome}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-jt-muted">
              <p>
                O cadastro sai do banco de dados de vez, junto com a vida ministerial, as anotações,
                os documentos, a foto e as matrículas e presenças na EBD. Não dá para desfazer.
              </p>
              {membro?.userId ? (
                <p className="rounded-lg bg-jt-panel-2 p-2.5 text-xs text-jt-text">
                  Essa pessoa tem login no CRM. A conta continua existindo; no próximo acesso o
                  sistema pede o cadastro de novo. Para tirar o acesso, use Configurações ›
                  Usuários.
                </p>
              ) : null}
              {erro ? <p className="text-xs text-jt-coral">{erro}</p> : null}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={excluindo}>Cancelar</AlertDialogCancel>
          <button
            type="button"
            disabled={excluindo || !membro}
            onClick={() => membro && onConfirmar(membro)}
            className="jt-pill bg-jt-coral text-white hover:brightness-110 disabled:opacity-50"
          >
            {excluindo ? "Excluindo…" : "Excluir membro"}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ImportarDialog({
  aberto,
  onOpenChange,
  congregacoes,
  onImportar,
  importando,
  resultado,
}: {
  aberto: boolean;
  onOpenChange: (v: boolean) => void;
  congregacoes: { id: string; nome: string }[];
  onImportar: (linhas: string, lgpd: boolean) => void;
  importando: boolean;
  resultado: string;
}) {
  const arquivoCsv = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [lgpd, setLgpd] = useState(false);

  const linhas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.toLowerCase().startsWith("nome_completo"));

  const baixarModelo = () => {
    const exemplo = `${CABECALHO_CSV}\n${EXEMPLO_CSV}`;
    const url = URL.createObjectURL(
      new Blob([`\uFEFF${exemplo}`], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-membros.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden border-jt-line bg-jt-panel text-jt-text sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Upload className="h-5 w-5 text-jt-gold" aria-hidden />
            Incluir membros em lote
          </DialogTitle>
          <DialogDescription className="text-jt-muted">
            Uma pessoa por linha, com os campos separados por ponto e vírgula.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-1">
          <div className="rounded-xl border border-jt-line bg-jt-panel-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-jt-text">Ordem dos campos</p>
              <button
                type="button"
                onClick={baixarModelo}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-jt-blue hover:underline"
              >
                <Download className="h-3.5 w-3.5" aria-hidden /> Baixar modelo
              </button>
            </div>
            <ol className="mt-2 flex flex-wrap gap-1.5">
              {CABECALHO_CSV.split(";").map((campo, i) => (
                <li
                  key={campo}
                  className="rounded-full border border-jt-line bg-jt-panel px-2 py-0.5 text-[11px] text-jt-muted"
                >
                  <span className="num mr-1 text-jt-text">{i + 1}</span>
                  {campo}
                </li>
              ))}
            </ol>
            <p className="mt-2 text-[11px] text-jt-muted">
              Congregação pelo nome exato: {congregacoes.map((c) => c.nome).join(", ") || "nenhuma"}
              .
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-jt-text">Linhas</span>
              <button
                type="button"
                onClick={() => arquivoCsv.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-jt-blue hover:underline"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden /> Escolher arquivo .csv
              </button>
              <input
                ref={arquivoCsv}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setTexto(await file.text());
                  e.target.value = "";
                }}
              />
            </div>
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={7}
              spellCheck={false}
              placeholder={EXEMPLO_CSV}
              className="num w-full resize-none whitespace-pre rounded-xl border border-jt-line bg-jt-panel-2 p-3 text-xs leading-relaxed text-jt-text placeholder:text-jt-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold"
            />
            <p className="mt-1.5 text-xs text-jt-muted">
              {linhas.length === 0
                ? "Nenhuma linha ainda."
                : `${linhas.length} pessoa(s) prontas para importar.`}
            </p>
          </div>

          <label
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition",
              lgpd ? "border-jt-success/50 bg-green-50/50 dark:bg-green-950/20" : "border-jt-line",
            )}
          >
            <input
              type="checkbox"
              checked={lgpd}
              onChange={(e) => setLgpd(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-jt-muted">
              <span className="block font-medium text-jt-text">Aceite da LGPD</span>
              Confirmo que essas pessoas autorizaram o uso dos dados fora do sistema. O cadastro
              fica gravado como aceito.
            </span>
          </label>

          {resultado ? (
            <p className="rounded-xl border border-jt-line bg-jt-panel-2 p-3 text-xs text-jt-text">
              {resultado}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <PillButton variante="ghost" onClick={() => onOpenChange(false)}>
            Fechar
          </PillButton>
          <PillButton
            onClick={() => onImportar(texto, lgpd)}
            disabled={importando || linhas.length === 0 || !lgpd}
          >
            {importando
              ? "Importando…"
              : `Importar ${linhas.length > 0 ? `${linhas.length} membro(s)` : ""}`.trim()}
          </PillButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MembrosLista() {
  const queryClient = useQueryClient();
  const { data: acesso, isLoading: carregandoAcesso } = useAcesso();
  const pode = podeVer({ tipo: "modulo", modulo: "membros" }, acesso);
  const podeGerenciar = podeVer({ tipo: "modulo", modulo: "membros_gerenciar" }, acesso);
  const podeVerAnotacoes = podeVer({ tipo: "modulo", modulo: "anotacoes_pastorais" }, acesso);
  const isAdmin = acesso?.isAdmin ?? false;

  const [busca, setBusca] = useState("");
  const [agrupado, setAgrupado] = usePreferencia("membros", "agrupado", true);
  const [filtroCongregacao, setFiltroCongregacao] = usePreferenciaSet<string>(
    "membros",
    "filtroCongregacao",
  );
  const [filtroStatus, setFiltroStatus] = usePreferenciaSet<"completo" | "basico">(
    "membros",
    "filtroStatus",
    ["completo", "basico"],
  );
  const [colunas, setColunas] = useColunasVisiveis<ColunaKey>(
    "membros",
    COLUNAS_TABELA.map((c) => c.chave),
  );
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const [ordem, setOrdem] = usePreferencia<OrdemKey>("membros", "ordem", "nome");
  const [direcao, setDirecao] = usePreferencia<"asc" | "desc">("membros", "direcao", "asc", [
    "asc",
    "desc",
  ]);
  const [pagina, setPagina] = useState(1);
  const [tamanhoPagina, setTamanhoPagina] = usePreferencia(
    "membros",
    "tamanho",
    10,
    [10, 25, 50, 100],
  );
  const [importar, setImportar] = useState(false);
  const [novoMembro, setNovoMembro] = useState(false);
  const [editando, setEditando] = useState<Membro | null>(null);
  const [erroNovo, setErroNovo] = useState("");
  const [avisoConvite, setAvisoConvite] = useState("");
  const [resultadoImport, setResultadoImport] = useState("");
  const [excluindo, setExcluindo] = useState<Membro | null>(null);
  const [erroExcluir, setErroExcluir] = useState("");

  const usuarioId =
    useQuery({
      queryKey: ["sessao-usuario-id"],
      queryFn: async () => (await supabase.auth.getSession()).data.session?.user.id ?? null,
    }).data ?? null;

  // Cargo de cada membro, para a coluna da tabela. Sem a migração, fica vazio.
  const cargos = useQuery({
    queryKey: ["membros-ministerio"],
    enabled: pode,
    queryFn: async () => {
      const { data, error } = await supabase.from("membro_ministerio").select("cadastro_id, cargo");
      if (error) return new Map<string, string>();
      return new Map(
        (data ?? []).filter((m) => m.cargo).map((m) => [m.cadastro_id, m.cargo as string]),
      );
    },
  }).data;

  const consulta = useQuery({
    queryKey: ["membros-lista"],
    enabled: pode,
    queryFn: async () => {
      const [cadastros, congregacoes] = await Promise.all([
        supabase
          .from("cadastros")
          .select(
            "id, user_id, nome_completo, congregacao_id, compartilhou_dados_complementares, data_nascimento, cpf, rg, telefone, email, endereco, numero, complemento, cidade, cep, data_cadastro",
          )
          .order("nome_completo"),
        supabase.from("congregacoes").select("id, nome").order("nome"),
      ]);
      if (cadastros.error) throw cadastros.error;
      if (congregacoes.error) throw congregacoes.error;

      const nomePorId = new Map((congregacoes.data ?? []).map((c) => [c.id, c.nome]));
      const linhas: Membro[] = (cadastros.data ?? []).map((c) => ({
        id: c.id,
        userId: c.user_id,
        nome: c.nome_completo,
        congregacaoId: c.congregacao_id ?? "",
        congregacao: c.congregacao_id ? (nomePorId.get(c.congregacao_id) ?? "—") : "—",
        completo: c.compartilhou_dados_complementares,
        nascimento: c.data_nascimento,
        cpf: c.cpf,
        rg: c.rg,
        telefone: c.telefone,
        email: c.email,
        endereco: c.endereco,
        numero: c.numero ?? "",
        complemento: c.complemento ?? "",
        bairro: (c as { bairro?: string | null }).bairro ?? "",
        pontoReferencia: (c as { ponto_referencia?: string | null }).ponto_referencia ?? "",
        cidade: c.cidade,
        cep: c.cep,
        cadastro: c.data_cadastro,
      }));
      return { linhas, congregacoes: congregacoes.data ?? [] };
    },
  });

  const todos = useMemo(() => consulta.data?.linhas ?? [], [consulta.data]);
  const congregacoes = consulta.data?.congregacoes ?? [];

  const fotos = useFotosMembros(pode).data;
  const [avisoFoto, setAvisoFoto] = useState("");

  const atualizarFotos = async (texto: string) => {
    setErroNovo("");
    setAvisoFoto(texto);
    await queryClient.invalidateQueries({ queryKey: ["fotos-membros"] });
    await queryClient.invalidateQueries({ queryKey: ["foto-assinada"] });
  };

  const trocarFotoMembro = useMutation({
    mutationFn: async (file: File) => {
      if (!editando) throw new Error("sem membro");
      await enviarFoto(caminhoFotoMembro(editando.id), file);
      await registrarAuditoria({
        acao: "trocou foto",
        entidade: "cadastro",
        entidadeId: editando.id,
        detalhe: editando.nome,
      });
    },
    onSuccess: () => atualizarFotos("Foto atualizada."),
    onError: (e) => {
      setAvisoFoto("");
      setErroNovo(mensagemErroFoto(e, mensagemErro));
    },
  });

  const removerFotoMembro = useMutation({
    mutationFn: async () => {
      if (!editando) throw new Error("sem membro");
      await removerFotoArquivo(caminhoFotoMembro(editando.id));
      await registrarAuditoria({
        acao: "removeu foto",
        entidade: "cadastro",
        entidadeId: editando.id,
        detalhe: editando.nome,
      });
    },
    onSuccess: () => atualizarFotos("Foto removida."),
    onError: (e) => {
      setAvisoFoto("");
      setErroNovo(mensagemErroFoto(e, mensagemErro));
    },
  });

  const criarMembro = useMutation({
    mutationFn: async ({
      form,
      lgpd,
      ministerio,
    }: {
      form: FormMembro;
      lgpd: boolean;
      ministerio: Ministerio | null;
    }) => {
      if (!lgpd) throw new Error("lgpd");
      const gravarMinisterio = async (cadastroId: string) => {
        if (!ministerio) return;
        if (!editando && ministerioVazio(ministerio)) return;
        try {
          await salvarMinisterio(cadastroId, ministerio);
        } catch (e) {
          if (!tabelaAusente(e as { code?: string })) throw e;
        }
      };
      const base = {
        ...(editando ? {} : { user_id: null }),
        nome_completo: form.nome_completo.trim(),
        data_nascimento: form.data_nascimento,
        cpf: form.cpf,
        rg: form.rg,
        telefone: form.telefone,
        email: form.email.trim().toLowerCase(),
        congregacao_id: form.congregacao_id || null,
        endereco: form.endereco.trim(),
        numero: form.numero.trim() || null,
        complemento: form.complemento.trim() || null,
        cidade: form.cidade.trim(),
        cep: form.cep,
        compartilhou_dados_complementares: false,
        lgpd_aceito: true,
      };
      const referencia = form.ponto_referencia.trim();
      const bairro = form.bairro.trim();
      const comReferencia = {
        ...base,
        ...(referencia ? { ponto_referencia: referencia } : {}),
        ...(bairro ? { bairro } : {}),
      };

      if (editando) {
        // Editar o membro não mexe na resposta dele aos dados complementares:
        // gravar "false" aqui apagava o que a pessoa compartilhou.
        const { compartilhou_dados_complementares: _c1, ...comReferenciaEdicao } = comReferencia;
        const { compartilhou_dados_complementares: _c2, ...baseEdicao } = base;
        let { error } = await supabase
          .from("cadastros")
          .update(comReferenciaEdicao as never)
          .eq("id", editando.id);
        // A coluna ponto_referencia entra pela migração 20260828230000; enquanto
        // o banco não a tiver, o cadastro segue sem ela em vez de falhar.
        if (error?.code === "PGRST204" && referencia) {
          ({ error } = await supabase.from("cadastros").update(baseEdicao).eq("id", editando.id));
        }
        if (error) throw error;
        await gravarMinisterio(editando.id);
        await registrarAuditoria({
          acao: "editou",
          entidade: "cadastro",
          entidadeId: editando.id,
          detalhe: form.nome_completo.trim(),
        });
        return;
      }

      let { data, error } = await supabase
        .from("cadastros")
        .insert(comReferencia as never)
        .select("id")
        .single();
      if (error?.code === "PGRST204" && referencia) {
        ({ data, error } = await supabase.from("cadastros").insert(base).select("id").single());
      }
      if (error) throw error;
      if (data?.id) await gravarMinisterio(data.id);
      await registrarAuditoria({
        acao: "criou",
        entidade: "cadastro",
        entidadeId: data?.id ?? null,
        detalhe: form.nome_completo.trim(),
      });
    },
    onSuccess: async () => {
      setNovoMembro(false);
      setEditando(null);
      setErroNovo("");
      await queryClient.invalidateQueries({ queryKey: ["membros-lista"] });
      await queryClient.invalidateQueries({ queryKey: ["membros-painel"] });
      await queryClient.invalidateQueries({ queryKey: ["membros-ministerio"] });
      await queryClient.invalidateQueries({ queryKey: ["membro-ministerio"] });
      await queryClient.invalidateQueries({ queryKey: ["congregacoes-lista"] });
    },
    onError: (e) =>
      setErroNovo((e as Error).message === "lgpd" ? "Confirme o aceite da LGPD." : mensagemErro(e)),
  });

  const excluirMembro = useMutation({
    mutationFn: async (membro: Membro) => {
      const { data, error } = await supabase
        .from("cadastros")
        .delete()
        .eq("id", membro.id)
        .select("id");
      if (error) throw error;
      // RLS não dá erro quando bloqueia: só não apaga nada.
      if (!data || data.length === 0) throw new Error("sem-permissao");
      // Só depois de o cadastro sair: se a exclusão falhar, nada se perde.
      await limparArquivosDoMembro(membro.id);
      await registrarAuditoria({
        acao: "excluiu",
        entidade: "cadastro",
        entidadeId: membro.id,
        detalhe: membro.nome,
      });
      return membro;
    },
    onSuccess: async (membro) => {
      setExcluindo(null);
      setErroExcluir("");
      if (editando?.id === membro.id) {
        setNovoMembro(false);
        setEditando(null);
      }
      setAvisoConvite(`${membro.nome} foi excluído(a) do CRM.`);
      await queryClient.invalidateQueries({ queryKey: ["membros-lista"] });
      await queryClient.invalidateQueries({ queryKey: ["membros-painel"] });
      await queryClient.invalidateQueries({ queryKey: ["membros-ministerio"] });
      await queryClient.invalidateQueries({ queryKey: ["fotos-membros"] });
      await queryClient.invalidateQueries({ queryKey: ["congregacoes-lista"] });
    },
    onError: (e) => {
      const err = e as { code?: string; message?: string };
      setErroExcluir(
        err.message === "sem-permissao"
          ? "O banco não deixou excluir. Só administradores podem excluir membros."
          : err.code === "23503"
            ? "Esse membro ainda tem registros ligados na EBD. Aplique a migração “membros_ficha” e tente de novo."
            : mensagemErro(e),
      );
    },
  });

  const pedirExclusao = (m: Membro) => {
    setErroExcluir("");
    setExcluindo(m);
  };

  const convidar = useMutation({
    mutationFn: async (membro: Membro) => {
      const r = await convidarPessoa({ data: { email: membro.email, nome: membro.nome } });
      if (!r.enviado) throw new Error("convite");
      await registrarAuditoria({
        acao: "convidou",
        entidade: "cadastro",
        entidadeId: membro.id,
        detalhe: membro.email,
      });
      return membro;
    },
    onSuccess: (membro) => {
      setErroNovo("");
      setAvisoConvite(`Convite enviado para ${membro.email}. A pessoa define a senha pelo link.`);
    },
    onError: () =>
      setErroNovo(
        "Não foi possível enviar o convite. Confira se o e-mail está certo e se a conta ainda não existe.",
      ),
  });

  const importacao = useMutation({
    mutationFn: async ({ texto, lgpd }: { texto: string; lgpd: boolean }) => {
      if (!lgpd) throw new Error("lgpd");
      const idPorNome = new Map(congregacoes.map((c) => [c.nome.toLowerCase(), c.id]));
      const linhas = texto
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.toLowerCase().startsWith("nome_completo"));

      type NovoCadastro = Database["public"]["Tables"]["cadastros"]["Insert"];
      const registros: NovoCadastro[] = [];
      const problemas: string[] = [];

      linhas.forEach((linha, i) => {
        const campos = linha.split(";").map((c) => c.trim());
        const [
          nome,
          nascimento,
          cpf,
          rg,
          telefone,
          email,
          congregacao,
          endereco,
          numero,
          cidade,
          cep,
        ] = campos;
        const iso = dataParaISO(nascimento ?? "");
        if (!nome || !iso || !cpf || !rg || !telefone || !email || !endereco || !cidade || !cep) {
          problemas.push(`linha ${i + 1}: campos obrigatórios faltando`);
          return;
        }
        registros.push({
          user_id: null,
          nome_completo: nome,
          data_nascimento: iso,
          cpf,
          rg,
          telefone,
          email: email.toLowerCase(),
          congregacao_id: congregacao ? (idPorNome.get(congregacao.toLowerCase()) ?? null) : null,
          endereco,
          numero: numero || null,
          cidade,
          cep: semMascara(cep).length === 8 ? cep : cep,
          compartilhou_dados_complementares: false,
          lgpd_aceito: true,
        });
      });

      if (registros.length === 0) {
        return { inseridos: 0, problemas: problemas.length ? problemas : ["nenhuma linha válida"] };
      }

      const { error } = await supabase.from("cadastros").insert(registros);
      if (error) throw error;
      await registrarAuditoria({
        acao: "importou",
        entidade: "cadastro",
        detalhe: `${registros.length} membro(s)`,
      });
      return { inseridos: registros.length, problemas };
    },
    onSuccess: async (r) => {
      setResultadoImport(
        `${r.inseridos} membro(s) importado(s).` +
          (r.problemas.length ? ` Ignorados: ${r.problemas.join("; ")}` : ""),
      );
      await queryClient.invalidateQueries({ queryKey: ["membros-lista"] });
      await queryClient.invalidateQueries({ queryKey: ["membros-painel"] });
      await queryClient.invalidateQueries({ queryKey: ["congregacoes-lista"] });
    },
    onError: (erro) =>
      setResultadoImport(
        (erro as Error).message === "lgpd"
          ? "Confirme o aceite da LGPD antes de importar."
          : mensagemErro(erro),
      ),
  });

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = todos.filter((m) => {
      if (filtroCongregacao.size > 0 && !filtroCongregacao.has(m.congregacao)) return false;
      if (filtroStatus.size > 0 && !filtroStatus.has(m.completo ? "completo" : "basico")) {
        return false;
      }
      if (!termo) return true;
      return [m.nome, m.email, m.telefone, m.cpf, m.cidade, m.congregacao].some((v) =>
        (v ?? "").toLowerCase().includes(termo),
      );
    });

    const sinal = direcao === "asc" ? 1 : -1;
    return [...lista].sort((a, b) => {
      const campo = (m: Membro) =>
        ordem === "nome"
          ? m.nome
          : ordem === "congregacao"
            ? m.congregacao
            : ordem === "cidade"
              ? m.cidade
              : ordem === "nascimento"
                ? m.nascimento
                : m.cadastro;
      return campo(a).localeCompare(campo(b), "pt-BR") * sinal;
    });
  }, [todos, busca, filtroCongregacao, filtroStatus, ordem, direcao]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / tamanhoPagina));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const daPagina = filtrados.slice((paginaAtual - 1) * tamanhoPagina, paginaAtual * tamanhoPagina);

  const grupos = useMemo(() => {
    const mapa = new Map<string, Membro[]>();
    for (const m of daPagina) {
      mapa.set(m.congregacao, [...(mapa.get(m.congregacao) ?? []), m]);
    }
    return [...mapa];
  }, [daPagina]);

  const colSpan = 2 + colunas.size;

  const ordenar = (chave: OrdemKey) => {
    if (chave === ordem) setDirecao((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setOrdem(chave);
      setDirecao("asc");
    }
  };

  const abrirEdicao = (m: Membro) => {
    setEditando(m);
    setErroNovo("");
    setAvisoFoto("");
    setNovoMembro(true);
  };

  const exportar = () => {
    const cabecalho = [
      "Nome",
      "Congregação",
      "Status",
      "Nascimento",
      "CPF",
      "Telefone",
      "E-mail",
      "Cidade",
      "Cadastro",
    ];
    const linhas = filtrados.map((m) =>
      [
        m.nome,
        m.congregacao,
        m.completo ? "Completo" : "Básico",
        dataParaBR(m.nascimento),
        m.cpf,
        m.telefone,
        m.email,
        m.cidade,
        dataParaBR(m.cadastro.slice(0, 10)),
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(";"),
    );
    const csv = "﻿" + [cabecalho.join(";"), ...linhas].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `membros-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (carregandoAcesso) {
    return (
      <>
        <PageHeader titulo="Membros" />
        <Carregando />
      </>
    );
  }

  if (!pode) {
    return (
      <>
        <PageHeader titulo="Membros" />
        <SemPermissao mensagem="Sua conta não tem permissão de liderança para ver os membros." />
      </>
    );
  }

  return (
    <>
      <PageHeader
        titulo="Membros"
        contagem={
          <Badge variant="outline" className="num border-jt-line font-medium text-jt-muted">
            {filtrados.length} de {todos.length}
          </Badge>
        }
      />

      {erroNovo && !novoMembro ? <p className="mb-3 text-xs text-jt-coral">{erroNovo}</p> : null}
      {avisoConvite ? <p className="mb-3 text-xs text-jt-success">{avisoConvite}</p> : null}

      <TableShell>
        <TableToolbar>
          <TableSearch
            valor={busca}
            onChange={(v) => {
              setBusca(v);
              setPagina(1);
            }}
            placeholder="Buscar por nome, e-mail, telefone…"
          />

          <TableToolbarActions>
            <FilterMenu contador={filtroCongregacao.size + filtroStatus.size}>
              <DropdownMenuLabel>Congregação</DropdownMenuLabel>
              {congregacoes.map((c) => (
                <DropdownMenuCheckboxItem
                  key={c.id}
                  checked={filtroCongregacao.has(c.nome)}
                  onCheckedChange={(marcado) => {
                    setPagina(1);
                    setFiltroCongregacao((atual) => alternarNoSet(atual, c.nome, marcado === true));
                  }}
                >
                  {c.nome}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Status</DropdownMenuLabel>
              {(["completo", "basico"] as const).map((s) => (
                <DropdownMenuCheckboxItem
                  key={s}
                  checked={filtroStatus.has(s)}
                  onCheckedChange={(marcado) => {
                    setPagina(1);
                    setFiltroStatus((atual) => alternarNoSet(atual, s, marcado === true));
                  }}
                >
                  {s === "completo" ? "Completo" : "Básico"}
                </DropdownMenuCheckboxItem>
              ))}
            </FilterMenu>

            <ColumnsMenu
              colunas={COLUNAS_TABELA}
              visiveis={colunas}
              onToggle={(chave, marcada) =>
                setColunas((atual) => alternarNoSet(atual, chave, marcada))
              }
            />

            <GroupToggleButton
              agrupado={agrupado}
              rotulo="Agrupar por congregação"
              onToggle={() => setAgrupado((g) => !g)}
            />

            <ToolbarIconButton rotulo="Exportar CSV" onClick={exportar}>
              <Download className="h-4 w-4" aria-hidden />
            </ToolbarIconButton>

            {podeGerenciar ? (
              <>
                <PillButton
                  variante="outline"
                  onClick={() => {
                    setResultadoImport("");
                    setImportar(true);
                  }}
                  className="h-9 rounded-full px-4 text-[13px]"
                >
                  <Upload className="h-4 w-4" aria-hidden /> Incluir membros
                </PillButton>
                <PillButton
                  onClick={() => {
                    setEditando(null);
                    setErroNovo("");
                    setNovoMembro(true);
                  }}
                  className="h-9 rounded-full px-4 text-[13px]"
                >
                  <Plus className="h-4 w-4" aria-hidden /> Novo
                </PillButton>
              </>
            ) : null}
          </TableToolbarActions>
        </TableToolbar>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-jt-line hover:bg-transparent">
                <SortableHead
                  rotulo="Contato"
                  chave="nome"
                  atual={ordem}
                  direcao={direcao}
                  onOrdenar={ordenar}
                />
                {colunas.has("congregacao") ? (
                  <SortableHead
                    rotulo="Congregação"
                    chave="congregacao"
                    atual={ordem}
                    direcao={direcao}
                    onOrdenar={ordenar}
                  />
                ) : null}
                {colunas.has("cargo") ? (
                  <TableHead className="text-jt-muted">Cargo</TableHead>
                ) : null}
                {colunas.has("status") ? (
                  <TableHead className="text-jt-muted">Status</TableHead>
                ) : null}
                {colunas.has("nascimento") ? (
                  <SortableHead
                    rotulo="Nascimento"
                    chave="nascimento"
                    atual={ordem}
                    direcao={direcao}
                    onOrdenar={ordenar}
                  />
                ) : null}
                {colunas.has("cpf") ? <TableHead className="text-jt-muted">CPF</TableHead> : null}
                {colunas.has("telefone") ? (
                  <TableHead className="text-jt-muted">Telefone</TableHead>
                ) : null}
                {colunas.has("email") ? (
                  <TableHead className="text-jt-muted">E-mail</TableHead>
                ) : null}
                {colunas.has("cidade") ? (
                  <SortableHead
                    rotulo="Cidade"
                    chave="cidade"
                    atual={ordem}
                    direcao={direcao}
                    onOrdenar={ordenar}
                  />
                ) : null}
                {colunas.has("cadastro") ? (
                  <SortableHead
                    rotulo="Cadastro"
                    chave="cadastro"
                    atual={ordem}
                    direcao={direcao}
                    onOrdenar={ordenar}
                  />
                ) : null}
                <TableHead className="text-jt-muted">Ações</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {consulta.isLoading ? (
                <EmptyRow colSpan={colSpan}>Carregando…</EmptyRow>
              ) : consulta.isError ? (
                <EmptyRow colSpan={colSpan}>
                  Não foi possível carregar os membros. Tente novamente em instantes.
                </EmptyRow>
              ) : filtrados.length === 0 ? (
                <EmptyRow colSpan={colSpan}>Nenhum membro corresponde aos filtros.</EmptyRow>
              ) : agrupado ? (
                grupos.map(([congregacao, doGrupo], i) => (
                  <Fragment key={congregacao}>
                    <GroupHeaderRow
                      rotulo={congregacao}
                      contagem={doGrupo.length}
                      indice={i}
                      colSpan={colSpan}
                      recolhido={recolhidos.has(congregacao)}
                      onToggle={() =>
                        setRecolhidos((atual) =>
                          alternarNoSet(atual, congregacao, !atual.has(congregacao)),
                        )
                      }
                    />
                    {recolhidos.has(congregacao)
                      ? null
                      : doGrupo.map((m) => (
                          <MembroRow
                            key={m.id}
                            linha={m}
                            fotoUrl={fotos?.get(m.id) ?? null}
                            cargo={cargos?.get(m.id) ?? null}
                            colunas={colunas}
                            podeGerenciar={podeGerenciar}
                            podeExcluir={isAdmin}
                            convidando={convidar.isPending}
                            onEditar={abrirEdicao}
                            onConvidar={(alvo) => convidar.mutate(alvo)}
                            onExcluir={pedirExclusao}
                          />
                        ))}
                  </Fragment>
                ))
              ) : (
                daPagina.map((m) => (
                  <MembroRow
                    key={m.id}
                    linha={m}
                    fotoUrl={fotos?.get(m.id) ?? null}
                    cargo={cargos?.get(m.id) ?? null}
                    colunas={colunas}
                    podeGerenciar={podeGerenciar}
                    podeExcluir={isAdmin}
                    convidando={convidar.isPending}
                    onEditar={abrirEdicao}
                    onConvidar={(alvo) => convidar.mutate(alvo)}
                    onExcluir={pedirExclusao}
                  />
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <TablePagination
          pagina={paginaAtual}
          totalPaginas={totalPaginas}
          total={filtrados.length}
          tamanhoPagina={tamanhoPagina}
          onPagina={(atualizar) => setPagina((p) => atualizar(Math.min(p, totalPaginas)))}
          onTamanhoPagina={(n) => {
            setTamanhoPagina(n);
            setPagina(1);
          }}
          unidade="registros"
        />
      </TableShell>

      <MembroDialog
        aberto={novoMembro}
        onOpenChange={(v) => {
          setNovoMembro(v);
          if (!v) setEditando(null);
        }}
        editando={editando}
        congregacoes={congregacoes}
        onSalvar={(form, lgpd, ministerio) => criarMembro.mutate({ form, lgpd, ministerio })}
        salvando={criarMembro.isPending}
        erro={erroNovo}
        fotoUrl={editando ? (fotos?.get(editando.id) ?? null) : null}
        onTrocarFoto={(file) => trocarFotoMembro.mutate(file)}
        onRemoverFoto={() => removerFotoMembro.mutate()}
        enviandoFoto={trocarFotoMembro.isPending || removerFotoMembro.isPending}
        avisoFoto={avisoFoto}
        podeGerenciar={podeGerenciar}
        podeVerAnotacoes={podeVerAnotacoes}
        isAdmin={isAdmin}
        usuarioId={usuarioId}
        onExcluir={pedirExclusao}
      />

      <ExcluirMembroDialog
        membro={excluindo}
        onCancelar={() => setExcluindo(null)}
        onConfirmar={(m) => excluirMembro.mutate(m)}
        excluindo={excluirMembro.isPending}
        erro={erroExcluir}
      />

      <ImportarDialog
        aberto={importar}
        onOpenChange={setImportar}
        congregacoes={congregacoes}
        onImportar={(texto, lgpd) => importacao.mutate({ texto, lgpd })}
        importando={importacao.isPending}
        resultado={resultadoImport}
      />
    </>
  );
}
