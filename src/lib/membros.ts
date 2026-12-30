import { supabase } from "@/integrations/supabase/client";

/**
 * Ficha do membro: vida ministerial, anotações e documentos.
 * Tabelas da migração 20261229120000_membros_ficha.sql.
 */

export type Sexo = "M" | "F";

export const CARGOS = {
  M: [
    { valor: "diacono", rotulo: "Diácono" },
    { valor: "presbitero", rotulo: "Presbítero" },
    { valor: "evangelista", rotulo: "Evangelista" },
    { valor: "missionario", rotulo: "Missionário" },
    { valor: "pastor", rotulo: "Pastor" },
  ],
  F: [
    { valor: "diaconisa", rotulo: "Diaconisa" },
    { valor: "missionaria", rotulo: "Missionária" },
  ],
} as const satisfies Record<Sexo, readonly { valor: string; rotulo: string }[]>;

const ROTULO_CARGO = new Map<string, string>(
  [...CARGOS.M, ...CARGOS.F].map((c) => [c.valor, c.rotulo]),
);

export const rotuloCargo = (cargo: string | null | undefined) =>
  cargo ? (ROTULO_CARGO.get(cargo) ?? cargo) : "Membro";

/** O cargo só vale para o sexo dele; trocar o sexo limpa um cargo que não serve mais. */
export function cargoValido(sexo: string, cargo: string): boolean {
  if (!cargo) return true;
  if (sexo !== "M" && sexo !== "F") return false;
  return CARGOS[sexo].some((c) => c.valor === cargo);
}

export type Ministerio = {
  sexo: string;
  data_batismo_aguas: string;
  data_batismo_espirito: string;
  cargo: string;
  data_consagracao: string;
};

export const MINISTERIO_VAZIO: Ministerio = {
  sexo: "",
  data_batismo_aguas: "",
  data_batismo_espirito: "",
  cargo: "",
  data_consagracao: "",
};

/**
 * A tabela pode ainda não existir num banco que não recebeu a migração; aí o
 * PostgREST responde 42P01/PGRST205 e a tela segue sem a parte ministerial.
 */
export const tabelaAusente = (e: { code?: string } | null | undefined) =>
  e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST204";

export async function carregarMinisterio(cadastroId: string): Promise<Ministerio | null> {
  const { data, error } = await supabase
    .from("membro_ministerio")
    .select("sexo, data_batismo_aguas, data_batismo_espirito, cargo, data_consagracao")
    .eq("cadastro_id", cadastroId)
    .maybeSingle();
  if (error) {
    if (tabelaAusente(error)) return null;
    throw error;
  }
  return {
    sexo: data?.sexo ?? "",
    data_batismo_aguas: data?.data_batismo_aguas ?? "",
    data_batismo_espirito: data?.data_batismo_espirito ?? "",
    cargo: data?.cargo ?? "",
    data_consagracao: data?.data_consagracao ?? "",
  };
}

export async function salvarMinisterio(cadastroId: string, m: Ministerio) {
  const cargo = cargoValido(m.sexo, m.cargo) ? m.cargo : "";
  const { error } = await supabase.from("membro_ministerio").upsert(
    {
      cadastro_id: cadastroId,
      sexo: m.sexo || null,
      data_batismo_aguas: m.data_batismo_aguas || null,
      data_batismo_espirito: m.data_batismo_espirito || null,
      cargo: cargo || null,
      data_consagracao: cargo ? m.data_consagracao || null : null,
    },
    { onConflict: "cadastro_id" },
  );
  if (error) throw error;
}

export const ministerioVazio = (m: Ministerio) =>
  !m.sexo && !m.data_batismo_aguas && !m.data_batismo_espirito && !m.cargo;

/* Documentos --------------------------------------------------------------- */

export const BUCKET_DOCUMENTOS = "membros-documentos";
export const TAMANHO_MAXIMO_DOCUMENTO = 10 * 1024 * 1024;

/** Nome seguro para o Storage, preservando a extensão. */
function nomeArquivoSeguro(nome: string) {
  const limpo = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(-80);
  return limpo || "arquivo";
}

export function caminhoDocumento(cadastroId: string, nome: string) {
  return `${cadastroId}/${crypto.randomUUID()}-${nomeArquivoSeguro(nome)}`;
}

export async function urlDocumento(caminho: string, baixar?: string) {
  const { data, error } = await supabase.storage
    .from(BUCKET_DOCUMENTOS)
    .createSignedUrl(caminho, 60, baixar ? { download: baixar } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

/**
 * Apaga do Storage tudo o que pertence ao membro: documentos e foto.
 * Usado antes de excluir o cadastro; falha aqui não impede a exclusão.
 */
export async function limparArquivosDoMembro(cadastroId: string) {
  try {
    const lista = await supabase.storage.from(BUCKET_DOCUMENTOS).list(cadastroId, { limit: 1000 });
    const caminhos = (lista.data ?? []).map((f) => `${cadastroId}/${f.name}`);
    if (caminhos.length) await supabase.storage.from(BUCKET_DOCUMENTOS).remove(caminhos);
  } catch {
    // segue: arquivo órfão no bucket não atrapalha ninguém
  }
  try {
    await supabase.storage.from("avatares").remove([`membros/${cadastroId}`]);
  } catch {
    // idem
  }
}

/** Nome de quem está logado, para assinar anotações e envios. */
export async function nomeDaSessao() {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  return {
    id: user?.id ?? null,
    nome: (user?.user_metadata?.["nome"] as string | undefined) ?? user?.email ?? "—",
  };
}
