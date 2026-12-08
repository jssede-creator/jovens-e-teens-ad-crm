import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

/**
 * Fotos de perfil e de membros, no bucket "avatares".
 *
 * A leitura do bucket exige conta logada, então a URL pública
 * (getPublicUrl) não abre a imagem — era por isso que a foto aparecia
 * quebrada. Toda exibição passa por URL assinada, que funciona com o bucket
 * público ou privado.
 *
 * Caminhos:
 * - `<user_id>/perfil.<ext>` — foto que a própria pessoa envia em "Meus dados";
 * - `membros/<cadastro_id>` — foto que a liderança coloca na lista de membros.
 */
export const BUCKET_FOTOS = "avatares";
const VALIDADE_SEGUNDOS = 60 * 60;
const TAMANHO_MAXIMO = 2 * 1024 * 1024;

export const caminhoFotoMembro = (cadastroId: string) => `membros/${cadastroId}`;

/** Extrai o caminho no bucket de uma URL pública antiga (".../avatares/<caminho>?v=..."). */
export function caminhoDeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marcador = `/${BUCKET_FOTOS}/`;
  const i = url.indexOf(marcador);
  if (i < 0) return null;
  return decodeURIComponent(url.slice(i + marcador.length).split("?")[0] ?? "") || null;
}

/** Valida e envia a imagem, substituindo a anterior no mesmo caminho. */
export async function enviarFoto(caminho: string, file: File) {
  if (!file.type.startsWith("image/")) throw new Error("tipo");
  if (file.size > TAMANHO_MAXIMO) throw new Error("tamanho");
  const { error } = await supabase.storage
    .from(BUCKET_FOTOS)
    .upload(caminho, file, { upsert: true, contentType: file.type, cacheControl: "60" });
  if (error) throw error;
}

export async function removerFotoArquivo(caminho: string) {
  const { error } = await supabase.storage.from(BUCKET_FOTOS).remove([caminho]);
  if (error) throw error;
}

export function mensagemErroFoto(e: unknown, padrao: (e: unknown) => string) {
  const msg = (e as Error)?.message;
  if (msg === "tamanho") return "A imagem passa de 2 MB. Envie uma menor.";
  if (msg === "tipo") return "Envie um arquivo de imagem (JPG, PNG ou WEBP).";
  if (/row-level security|unauthorized|403/i.test(msg ?? "")) {
    return "Sem permissão para salvar a foto. Peça ao administrador para aplicar a migração de fotos no banco.";
  }
  return padrao(e);
}

/** URL assinada de um caminho no bucket (ou null, se não houver foto). */
export function useFotoAssinada(caminho: string | null | undefined, versao?: number) {
  return useQuery({
    queryKey: ["foto-assinada", caminho, versao ?? 0],
    enabled: Boolean(caminho),
    staleTime: (VALIDADE_SEGUNDOS - 300) * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(BUCKET_FOTOS)
        .createSignedUrl(caminho!, VALIDADE_SEGUNDOS);
      if (error) return null;
      return data.signedUrl;
    },
  });
}

/**
 * Fotos de todos os membros que têm uma, em duas chamadas: lista a pasta
 * "membros" e assina as URLs de uma vez. Devolve cadastro_id → URL.
 */
export function useFotosMembros(habilitado: boolean) {
  return useQuery({
    queryKey: ["fotos-membros"],
    enabled: habilitado,
    staleTime: (VALIDADE_SEGUNDOS - 300) * 1000,
    queryFn: async () => {
      const mapa = new Map<string, string>();
      const lista = await supabase.storage
        .from(BUCKET_FOTOS)
        .list("membros", { limit: 1000, sortBy: { column: "name", order: "asc" } });
      if (lista.error) return mapa;
      const nomes = (lista.data ?? [])
        .filter((f) => f.id && f.name !== ".emptyFolderPlaceholder")
        .map((f) => f.name);
      if (nomes.length === 0) return mapa;
      const { data, error } = await supabase.storage.from(BUCKET_FOTOS).createSignedUrls(
        nomes.map((n) => caminhoFotoMembro(n)),
        VALIDADE_SEGUNDOS,
      );
      if (error) return mapa;
      for (const item of data ?? []) {
        if (item.signedUrl && item.path)
          mapa.set(item.path.replace(/^membros\//, ""), item.signedUrl);
      }
      return mapa;
    },
  });
}
