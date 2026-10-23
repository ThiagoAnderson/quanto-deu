/**
 * Resolução do que fazer com um código lido (câmera, leitor USB ou digitação).
 *
 * Funções puras, sem React Native e sem rede, para poderem ser testadas
 * (`tests/productLookup.test.ts`). A busca externa (Open Food Facts) fica em
 * `openFoodFacts.ts`; aqui só decidimos entre:
 *
 *   1. QR com payload JSON      -> `parseProductPayload` (sem requisição)
 *   2. código já cadastrado     -> produto do catálogo + último preço pago
 *   3. código desconhecido      -> `unknown` (a tela decide buscar online)
 *
 * REGRA DE OURO (igual a `barcode.ts`): código de barras é sempre string.
 */

import type { ProductRecord, PurchaseRecord } from "../data/repository";
import { isValidBarcode, normalizeBarcode } from "./barcode";

/** Dados de produto que podem preencher uma linha da compra. */
export type ProductAutofill = {
  name: string;
  barcode?: string;
  brand?: string;
  category?: string;
  packageSize?: string;
  unit?: string;
  /** Preço unitário em reais, quando a fonte informa. */
  price?: number;
};

export type ScanResolution =
  /** Código já está no catálogo do usuário. `price` vem do payload ou do histórico. */
  | { kind: "known"; product: ProductRecord; price?: number; priceSource?: "payload" | "history" }
  /** QR com dados completos do produto, ainda fora do catálogo. */
  | { kind: "payload"; data: ProductAutofill }
  /** Código válido, mas sem cadastro: a tela pode consultar a base online. */
  | { kind: "unknown"; barcode: string }
  /** Conteúdo que não é código de barras válido nem payload reconhecido. */
  | { kind: "invalid" };

const MAX_NAME = 160;

/** Aceita "4,99", "4.99", "1.234,50" e números. Retorna undefined se inválido. */
export function parsePriceValue(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : undefined;
  }
  if (typeof value !== "string") return undefined;
  const text = value.trim().replace(/^R\$\s*/i, "");
  if (!text) return undefined;
  // Se há vírgula, ela é o separador decimal e os pontos são milhar ("1.234,50").
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : undefined;
}

function pickString(source: Record<string, unknown>, keys: string[], max: number): string | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, max);
  }
  return undefined;
}

/**
 * Lê um QR cujo conteúdo é um JSON de produto. Chaves aceitas (pt/en):
 * barcode|ean|gtin|codigo, name|nome|descricao|description, price|preco|valor,
 * category|categoria, brand|marca, unit|unidade, packageSize|embalagem.
 *
 * Retorna `null` se não for JSON, não for objeto, ou não tiver nome nem
 * código de barras válido. Um código de barras inválido dentro do payload é
 * descartado (nunca salvamos lixo), mas não invalida o restante.
 */
export function parseProductPayload(content: string): ProductAutofill | null {
  const text = content.trim();
  if (!text.startsWith("{")) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;

  // O código pode vir como número em JSON mal gerado; String() evita crash,
  // mas zeros à esquerda já teriam sido perdidos — o checksum pega o caso.
  const rawBarcode = ["barcode", "ean", "gtin", "codigo"]
    .map((key) => source[key])
    .find((value) => typeof value === "string" || typeof value === "number");
  const digits = rawBarcode != null ? normalizeBarcode(String(rawBarcode)) : "";
  const barcode = digits && isValidBarcode(digits) ? digits : undefined;

  const name = pickString(source, ["name", "nome", "descricao", "description"], MAX_NAME);
  if (!name && !barcode) return null;

  const priceRaw = ["price", "preco", "valor"].map((key) => source[key]).find((value) => value != null);

  return {
    name: name ?? "",
    barcode,
    brand: pickString(source, ["brand", "marca"], 120),
    category: pickString(source, ["category", "categoria"], 80),
    packageSize: pickString(source, ["packageSize", "embalagem"], 60),
    unit: pickString(source, ["unit", "unidade"], 30),
    price: parsePriceValue(priceRaw),
  };
}

/**
 * Último preço unitário pago por produto (compra mais recente vence; em
 * empate de data, a de maior id). Usa só dados reais do usuário.
 */
export function buildLastPriceMap(purchases: PurchaseRecord[]): Record<number, number> {
  const best = new Map<number, { time: number; purchaseId: number; price: number }>();
  for (const purchase of purchases) {
    const time = new Date(purchase.date).getTime();
    if (Number.isNaN(time)) continue;
    for (const item of purchase.items) {
      const current = best.get(item.productId);
      if (!current || time > current.time || (time === current.time && purchase.id > current.purchaseId)) {
        best.set(item.productId, { time, purchaseId: purchase.id, price: item.unitPrice });
      }
    }
  }
  const result: Record<number, number> = {};
  best.forEach((entry, productId) => {
    result[productId] = entry.price;
  });
  return result;
}

export function findProductByBarcode(products: ProductRecord[], barcode: string): ProductRecord | undefined {
  const digits = normalizeBarcode(barcode);
  if (!digits) return undefined;
  return products.find((product) => product.barcode && normalizeBarcode(product.barcode) === digits);
}

/** Decide o que fazer com o conteúdo lido. Não faz rede. */
export function resolveScan(
  content: string,
  context: { products: ProductRecord[]; lastPrices?: Record<number, number> },
): ScanResolution {
  const { products, lastPrices = {} } = context;

  const payload = parseProductPayload(content);
  if (payload) {
    const known = payload.barcode ? findProductByBarcode(products, payload.barcode) : undefined;
    if (known) {
      // Catálogo é a fonte da verdade para identidade; o preço do QR vence o histórico.
      const historyPrice = lastPrices[known.id];
      return payload.price != null
        ? { kind: "known", product: known, price: payload.price, priceSource: "payload" }
        : { kind: "known", product: known, price: historyPrice, priceSource: historyPrice != null ? "history" : undefined };
    }
    return payload.name ? { kind: "payload", data: payload } : { kind: "unknown", barcode: payload.barcode as string };
  }

  // Só dígitos (com espaço/hífen/ponto de formatação). Evita "inventar" um
  // código a partir dos números de uma URL ou texto qualquer.
  if (!/^[\d\s.-]+$/.test(content.trim())) return { kind: "invalid" };
  const digits = normalizeBarcode(content);
  if (!isValidBarcode(digits)) return { kind: "invalid" };

  const known = findProductByBarcode(products, digits);
  if (known) {
    const price = lastPrices[known.id];
    return { kind: "known", product: known, price, priceSource: price != null ? "history" : undefined };
  }
  return { kind: "unknown", barcode: digits };
}

/** Preço em texto para o campo (vírgula decimal, 2 casas): 4.5 -> "4,50". */
export function formatPriceField(price: number): string {
  return price.toFixed(2).replace(".", ",");
}
