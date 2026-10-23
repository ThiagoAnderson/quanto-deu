/**
 * Consulta de produto por código de barras na Open Food Facts (base pública
 * e gratuita, sem chave de API, com boa cobertura de produtos brasileiros).
 *
 * Limites que a tela precisa respeitar:
 *  - A base NÃO tem preço. O preço vem do histórico do usuário ou fica manual.
 *  - A cobertura é de alimentos/bebidas; limpeza e higiene aparecem menos.
 *    Quando não achar, a tela libera o cadastro manual.
 *  - Nunca lança exceção: falha de rede vira `{ found: false, reason: "network" }`.
 */

import { normalizeBarcode } from "./barcode";
import type { ProductAutofill } from "./productLookup";

export type OffLookupResult =
  | { found: true; data: ProductAutofill }
  | { found: false; reason: "not_found" | "network" | "invalid" };

type OffProduct = {
  product_name?: string;
  product_name_pt?: string;
  generic_name?: string;
  brands?: string;
  quantity?: string;
  categories_tags?: string[];
};

type OffResponse = { status?: number; product?: OffProduct };

const OFF_FIELDS = "product_name,product_name_pt,generic_name,brands,quantity,categories_tags";
const TIMEOUT_MS = 6000;

/** Categorias do app (ver CATEGORIES em ProductFormScreen). */
export type AppCategory = "Alimentos" | "Limpeza" | "Higiene" | "Bebidas" | "Outros";

// Correspondência EXATA (nunca por substring): "tea" casaria com "steak" e
// "wine" com "swine". Bebidas: tag completa. Limpeza/higiene: palavra inteira
// do slug (separado por hífen), que não aparece em tags de alimentos.
// Obs.: "en:plant-based-foods-and-beverages" é raiz de arroz/feijão e NÃO pode virar Bebidas.
const BEVERAGE_TAGS = new Set([
  "en:beverages",
  "en:waters",
  "en:sodas",
  "en:carbonated-drinks",
  "en:fruit-juices",
  "en:juices-and-nectars",
  "en:beers",
  "en:wines",
  "en:alcoholic-beverages",
  "en:non-alcoholic-beverages",
  "en:teas",
  "en:energy-drinks",
]);
const CLEANING_WORDS = new Set(["cleaning", "detergents", "detergent", "laundry", "disinfectants", "bleach"]);
const HYGIENE_WORDS = new Set(["hygiene", "cosmetics", "shampoos", "toothpastes", "soaps", "deodorants"]);

function slugWords(tag: string): string[] {
  return tag.toLowerCase().replace(/^[a-z]{2}:/, "").split("-");
}

export function mapOffCategory(tags: string[] | undefined): AppCategory | undefined {
  if (!tags || tags.length === 0) return undefined;
  const words = tags.flatMap(slugWords);
  if (words.some((word) => CLEANING_WORDS.has(word))) return "Limpeza";
  if (words.some((word) => HYGIENE_WORDS.has(word))) return "Higiene";
  if (tags.some((tag) => BEVERAGE_TAGS.has(tag.toLowerCase()))) return "Bebidas";
  return "Alimentos";
}

function clean(value: string | undefined, max: number): string | undefined {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : undefined;
}

/** Converte a resposta da API em dados para o formulário. Retorna null sem nome utilizável. */
export function mapOffProduct(product: OffProduct | undefined, barcode: string): ProductAutofill | null {
  if (!product) return null;
  const baseName = clean(product.product_name_pt, 160) ?? clean(product.product_name, 160) ?? clean(product.generic_name, 160);
  if (!baseName) return null;

  const packageSize = clean(product.quantity, 60);
  // "Arroz Branco" + "5 kg" -> "Arroz Branco 5 kg" (padrão de nome que o app usa: "Arroz 5kg").
  const compact = (text: string) => text.toLowerCase().replace(/\s+/g, "");
  const name =
    packageSize && !compact(baseName).includes(compact(packageSize))
      ? `${baseName} ${packageSize}`.slice(0, 160)
      : baseName;

  const brand = clean(product.brands?.split(",")[0], 120);

  return {
    name,
    barcode,
    brand,
    packageSize,
    category: mapOffCategory(product.categories_tags),
  };
}

export async function lookupOpenFoodFacts(
  rawBarcode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OffLookupResult> {
  const barcode = normalizeBarcode(rawBarcode);
  if (!barcode) return { found: false, reason: "invalid" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${OFF_FIELDS}`;
    const response = await fetchImpl(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    // A API responde 404 com JSON {status:0} para produto inexistente.
    if (response.status === 404) return { found: false, reason: "not_found" };
    if (!response.ok) return { found: false, reason: "network" };

    const json = (await response.json()) as OffResponse;
    if (json.status !== 1) return { found: false, reason: "not_found" };

    const data = mapOffProduct(json.product, barcode);
    return data ? { found: true, data } : { found: false, reason: "not_found" };
  } catch {
    return { found: false, reason: "network" };
  } finally {
    clearTimeout(timer);
  }
}
