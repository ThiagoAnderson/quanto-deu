import { supabase } from "./supabase";

/**
 * Onde a foto do produto realmente mora. Hoje, em modo demonstração (sem
 * Supabase configurado), guardamos só a URI local do arquivo — funciona bem
 * no aparelho onde foi tirada a foto, mas não sincroniza entre aparelhos.
 *
 * Quando o Supabase está configurado, fazemos upload para o bucket
 * `product-images` e guardamos a URL pública — é isso que permite abrir a
 * mesma foto em qualquer aparelho/loja depois. Isso é uma escolha
 * deliberada: NUNCA guardamos a imagem como base64 dentro do registro do
 * produto (deixaria cada produto com alguns MB de string e explodiria o
 * AsyncStorage/o banco).
 *
 * Pré-requisito único-vez (fora do código, painel do Supabase):
 *   1. Storage → criar bucket público chamado "product-images".
 *   2. Adicionar policy de INSERT/SELECT para usuários autenticados.
 */
export async function resolveProductImageUri(localUri: string): Promise<string> {
  if (/^https?:\/\//.test(localUri)) return localUri;
  if (!supabase) {
    return localUri; // modo demonstração: guarda a URI local mesmo
  }

  try {
    const response = await fetch(localUri);
    const blob = await response.blob();
    const extension = localUri.split(".").pop()?.split("?")[0] || "jpg";
    const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;

    const { error } = await supabase.storage.from("product-images").upload(path, blob, {
      contentType: blob.type || "image/jpeg",
      upsert: false,
    });
    if (error) throw error;

    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    return data.publicUrl;
  } catch (error) {
    // Falha de upload (bucket ainda não criado, sem internet etc.) não deve
    // impedir o usuário de salvar o produto — cai de volta para a URI local.
    console.warn("Não foi possível enviar a foto para o Supabase Storage; usando a URI local.", error);
    return localUri;
  }
}

/** true quando a URI aponta para o Supabase Storage (URL remota), não para o disco do aparelho. */
export function isRemoteProductImage(uri: string | null | undefined): boolean {
  return Boolean(uri && /^https?:\/\//.test(uri));
}
