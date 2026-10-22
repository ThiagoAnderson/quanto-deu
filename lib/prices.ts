export type PriceOffer = {
  store: string;
  price: number;
  date: string;
};

export function orderOffersByPrice<T extends PriceOffer>(offers: readonly T[]): T[] {
  return [...offers].sort((left, right) => left.price - right.price);
}

export function lowestOffer<T extends PriceOffer>(offers: readonly T[]): T | undefined {
  return orderOffersByPrice(offers)[0];
}

/** Calcula a variação percentual entre o preço atual e o preço anterior de uma compra real. */
export function priceChangePercentage(current: number, previous?: number): number | null {
  if (!Number.isFinite(current) || previous === undefined || !Number.isFinite(previous) || previous <= 0) {
    return null;
  }
  return ((current - previous) / previous) * 100;
}

/**
 * Funções abaixo centralizam os cálculos que antes ficavam espalhados pelas
 * telas. Todas operam sobre dados reais de purchase_items — nenhuma cria
 * histórico ou preço fictício; produto sem nenhum item registrado
 * simplesmente não tem estatística (retorna `undefined`).
 */

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/** Uma linha de item de compra: o mínimo necessário para os cálculos de preço/subtotal. */
export type PurchaseLineItem = {
  quantity: number;
  unitPrice: number;
};

/** subtotal = quantidade * preço unitário, arredondado para 2 casas decimais. */
export function calculateItemSubtotal(item: PurchaseLineItem): number {
  return round2(item.quantity * item.unitPrice);
}

/** Total de uma compra = soma dos subtotais de todos os seus itens. */
export function calculatePurchaseTotal(items: readonly PurchaseLineItem[]): number {
  return round2(items.reduce((sum, item) => sum + calculateItemSubtotal(item), 0));
}

/** Um registro de preço pago por um produto em uma compra real, usado nas estatísticas abaixo. */
export type ProductPriceRecord = {
  unitPrice: number;
  /** Data da compra (ISO string ou Date) — usada só para achar o registro mais recente. */
  date: string | Date;
};

const toTime = (date: string | Date): number => (date instanceof Date ? date.getTime() : new Date(date).getTime());

/** Preço pago na compra mais recente desse produto, ou `undefined` se nunca foi comprado. */
export function getLastPrice(records: readonly ProductPriceRecord[]): number | undefined {
  if (records.length === 0) return undefined;
  return [...records].sort((a, b) => toTime(b.date) - toTime(a.date))[0].unitPrice;
}

/** Menor preço já pago por esse produto, entre todas as compras registradas. */
export function getLowestPrice(records: readonly ProductPriceRecord[]): number | undefined {
  if (records.length === 0) return undefined;
  return Math.min(...records.map((record) => record.unitPrice));
}

/** Maior preço já pago por esse produto, entre todas as compras registradas. */
export function getHighestPrice(records: readonly ProductPriceRecord[]): number | undefined {
  if (records.length === 0) return undefined;
  return Math.max(...records.map((record) => record.unitPrice));
}

/** Preço médio pago por esse produto, entre todas as compras registradas. */
export function getAveragePrice(records: readonly ProductPriceRecord[]): number | undefined {
  if (records.length === 0) return undefined;
  const total = records.reduce((sum, record) => sum + record.unitPrice, 0);
  return round2(total / records.length);
}

/** Variação percentual entre o preço mais recente e o pago na compra anterior a ele. */
export function getPriceVariation(records: readonly ProductPriceRecord[]): number | null {
  if (records.length < 2) return null;
  const sorted = [...records].sort((a, b) => toTime(b.date) - toTime(a.date));
  return priceChangePercentage(sorted[0].unitPrice, sorted[1].unitPrice);
}

/**
 * Funções da Fase 6 (Comparar Preços / Comparar Cesta).
 *
 * Um supermercado só aparece no resultado se houver pelo menos uma compra
 * real registrada com o produto ali — nenhuma delas inventa preço. Preço
 * ausente nunca vira 0; vira `null`/entrada omitida, para a tela decidir
 * como mostrar "preço indisponível" ou "não há registro suficiente".
 */

/** Um preço realmente pago por um produto em um mercado, em uma data. */
export type StorePriceRecord = {
  storeId: number;
  storeName: string;
  unitPrice: number;
  date: string | Date;
};

/** Todos os mercados onde já existe pelo menos um registro de compra do produto (sem duplicar). */
export function getAvailableStoresForProduct(records: readonly StorePriceRecord[]): { storeId: number; storeName: string }[] {
  const seen = new Map<number, string>();
  for (const record of records) seen.set(record.storeId, record.storeName);
  return [...seen.entries()].map(([storeId, storeName]) => ({ storeId, storeName }));
}

export type ProductPriceComparisonEntry = {
  storeId: number;
  storeName: string;
  price: number;
  date: string | Date;
  /** Variação frente ao registro anterior do mesmo produto no mesmo mercado, ou null sem histórico suficiente. */
  variationPercent: number | null;
};

/**
 * Preço mais recente do produto em cada mercado onde ele já foi comprado,
 * do mais barato para o mais caro. Lista vazia quando o produto nunca foi
 * comprado — nunca dado fictício.
 */
export function compareProductPrices(records: readonly StorePriceRecord[]): ProductPriceComparisonEntry[] {
  const byStore = new Map<number, { storeName: string; entries: { price: number; date: string | Date }[] }>();
  for (const record of records) {
    const bucket = byStore.get(record.storeId) ?? { storeName: record.storeName, entries: [] };
    bucket.entries.push({ price: record.unitPrice, date: record.date });
    byStore.set(record.storeId, bucket);
  }

  const result: ProductPriceComparisonEntry[] = [];
  for (const [storeId, { storeName, entries }] of byStore.entries()) {
    const sorted = [...entries].sort((a, b) => toTime(b.date) - toTime(a.date));
    const [latest, previous] = sorted;
    result.push({
      storeId,
      storeName,
      price: latest.price,
      date: latest.date,
      variationPercent: previous ? priceChangePercentage(latest.price, previous.price) : null,
    });
  }
  return result.sort((a, b) => a.price - b.price);
}

/** Um preço real pago por UM dos produtos da cesta, em um mercado, em uma data. */
export type BasketPriceRecord = {
  productId: number;
  storeId: number;
  storeName: string;
  unitPrice: number;
  date: string | Date;
};

export type BasketStoreTotal = {
  storeId: number;
  storeName: string;
  /** Total estimado da cesta nesse mercado, ou `null` quando falta preço de ao menos um produto — nunca soma parcial disfarçada de total. */
  total: number | null;
  /** ids dos produtos sem preço registrado nesse mercado (para a tela explicar "preço indisponível"/"não há registro suficiente"). */
  missingProductIds: number[];
};

/**
 * Preço estimado de uma lista de produtos em cada mercado que tenha
 * histórico de pelo menos um deles. Quando falta preço de algum produto
 * naquele mercado, `total` fica `null` e o produto entra em
 * `missingProductIds` — a tela decide como comunicar isso.
 */
export function calculateBasketPrice(productIds: readonly number[], records: readonly BasketPriceRecord[]): BasketStoreTotal[] {
  if (productIds.length === 0) return [];

  // Só entram na comparação mercados com histórico de pelo menos um produto
  // da cesta — um mercado sem nenhum registro relevante nem deveria aparecer
  // como "incompleto", já que a cesta pedida não tem nada a ver com ele.
  const relevantIds = new Set(productIds);
  const relevantRecords = records.filter((record) => relevantIds.has(record.productId));

  const storeNames = new Map<number, string>();
  for (const record of relevantRecords) storeNames.set(record.storeId, record.storeName);

  const results: BasketStoreTotal[] = [];
  for (const [storeId, storeName] of storeNames.entries()) {
    let total = 0;
    let complete = true;
    const missingProductIds: number[] = [];

    for (const productId of productIds) {
      const matches = relevantRecords.filter((record) => record.storeId === storeId && record.productId === productId);
      if (matches.length === 0) {
        complete = false;
        missingProductIds.push(productId);
        continue;
      }
      const latest = [...matches].sort((a, b) => toTime(b.date) - toTime(a.date))[0];
      total += latest.unitPrice;
    }

    results.push({ storeId, storeName, total: complete ? round2(total) : null, missingProductIds });
  }

  return results.sort((a, b) => {
    if (a.total === null && b.total === null) return 0;
    if (a.total === null) return 1;
    if (b.total === null) return -1;
    return a.total - b.total;
  });
}

/**
 * Funções da Fase 7 (Dashboard + Estatísticas).
 *
 * Mesma regra das anteriores: nada é inventado. Sem compras suficientes, as
 * funções devolvem `undefined`/`[]`/`{}` — a tela é quem decide mostrar o
 * estado vazio ("Ainda não há dados suficientes para calcular esta
 * estatística."), nunca um valor fabricado (nem mesmo `0`).
 */

const MONTH_LABELS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export type PurchaseForStats = { id: number; storeId: number; date: string | Date; total: number };

export type MonthlySpendingEntry = { month: string; label: string; total: number; purchaseCount: number };

/** Gasto total por mês (aaaa-mm), derivado só de compras reais — nunca preenche meses sem compra. */
export function calculateMonthlySpending(purchases: readonly PurchaseForStats[]): MonthlySpendingEntry[] {
  const byMonth = new Map<string, { total: number; count: number }>();
  for (const purchase of purchases) {
    const date = purchase.date instanceof Date ? purchase.date : new Date(purchase.date);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const bucket = byMonth.get(key) ?? { total: 0, count: 0 };
    bucket.total += purchase.total;
    bucket.count += 1;
    byMonth.set(key, bucket);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, { total, count }]) => ({
      month,
      label: MONTH_LABELS[Number(month.slice(5, 7)) - 1] ?? month,
      total: round2(total),
      purchaseCount: count,
    }));
}

/** Gasto médio por compra. `undefined` sem nenhuma compra registrada. */
export function calculateAveragePurchase(purchases: readonly { total: number }[]): number | undefined {
  if (purchases.length === 0) return undefined;
  return round2(purchases.reduce((sum, purchase) => sum + purchase.total, 0) / purchases.length);
}

/** Preço médio de um produto (mesmo cálculo de `getAveragePrice`, com o nome usado na Fase 7). */
export function calculateAverageProductPrice(records: readonly ProductPriceRecord[]): number | undefined {
  return getAveragePrice(records);
}

export type PotentialSavingsInput = {
  productId: number;
  /** Preço da compra mais recente desse produto. */
  paidPrice: number;
  /** Menor preço já registrado para esse produto, em qualquer mercado/data. */
  lowestKnownPrice: number;
};

export type PotentialSavingsResult = {
  totalSavings: number;
  perProduct: { productId: number; savings: number }[];
};

/**
 * Quanto já foi "deixado na mesa" pagando o preço mais recente em vez do
 * menor preço já visto de cada produto. Produto onde o preço pago já é o
 * menor conhecido não entra na soma (economia = 0 não é um "achado").
 */
export function calculatePotentialSavings(inputs: readonly PotentialSavingsInput[]): PotentialSavingsResult {
  const perProduct = inputs
    .map((input) => ({ productId: input.productId, savings: round2(Math.max(0, input.paidPrice - input.lowestKnownPrice)) }))
    .filter((entry) => entry.savings > 0);
  return { totalSavings: round2(perProduct.reduce((sum, entry) => sum + entry.savings, 0)), perProduct };
}

export type ProductVariation = { productId: number; name: string; variationPercent: number };

/** Entre vários produtos (cada um já com sua variação calculada por `getPriceVariation`), acha quem mais subiu e quem mais caiu. */
export function findBiggestPriceMovers(entries: readonly ProductVariation[]): {
  biggestIncrease?: ProductVariation;
  biggestDecrease?: ProductVariation;
} {
  const finite = entries.filter((entry) => Number.isFinite(entry.variationPercent));
  const increases = finite.filter((entry) => entry.variationPercent > 0).sort((a, b) => b.variationPercent - a.variationPercent);
  const decreases = finite.filter((entry) => entry.variationPercent < 0).sort((a, b) => a.variationPercent - b.variationPercent);
  return { biggestIncrease: increases[0], biggestDecrease: decreases[0] };
}

/** Quantos mercados distintos já foram usados, a partir das compras reais. */
export function countDistinctStores(purchases: readonly { storeId: number }[]): number {
  return new Set(purchases.map((purchase) => purchase.storeId)).size;
}

export type GlobalPriceExtreme = { productId: number; productName: string; storeName: string; price: number; date: string | Date };
type GlobalPriceRecordInput = { productId: number; productName: string; storeName: string; unitPrice: number; date: string | Date };

/** Menor e maior preço já pagos, entre TODOS os produtos e compras — usado no card do dashboard. `{}` sem nenhuma compra. */
export function findGlobalPriceExtremes(records: readonly GlobalPriceRecordInput[]): { lowest?: GlobalPriceExtreme; highest?: GlobalPriceExtreme } {
  if (records.length === 0) return {};
  const sorted = [...records].sort((a, b) => a.unitPrice - b.unitPrice);
  const toExtreme = (record: GlobalPriceRecordInput): GlobalPriceExtreme => ({
    productId: record.productId,
    productName: record.productName,
    storeName: record.storeName,
    price: record.unitPrice,
    date: record.date,
  });
  return { lowest: toExtreme(sorted[0]), highest: toExtreme(sorted[sorted.length - 1]) };
}
