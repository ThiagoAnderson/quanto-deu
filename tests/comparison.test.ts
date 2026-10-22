import { describe, expect, it } from "vitest";
import { calculateBasketPrice, compareProductPrices, getAvailableStoresForProduct, type BasketPriceRecord, type StorePriceRecord } from "../lib/prices";

const BOM_PRECO = { id: 1, name: "Bom Preço" };
const CARREFOUR = { id: 2, name: "Carrefour" };
const PAGUE_MENOS = { id: 3, name: "Pague Menos" };

describe("getAvailableStoresForProduct", () => {
  it("lists every market with at least one real price record for the product", () => {
    const records: StorePriceRecord[] = [
      { storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 22.9, date: "2025-09-21" },
      { storeId: CARREFOUR.id, storeName: CARREFOUR.name, unitPrice: 24.9, date: "2025-09-20" },
    ];
    const stores = getAvailableStoresForProduct(records).map((store) => store.storeName);
    expect(stores).toEqual(expect.arrayContaining(["Bom Preço", "Carrefour"]));
    expect(stores).not.toContain("Pague Menos");
  });

  it("returns an empty list for a product with no purchase history", () => {
    expect(getAvailableStoresForProduct([])).toEqual([]);
  });
});

describe("compareProductPrices", () => {
  it("compares a product across several markets, using the most recent price at each", () => {
    const records: StorePriceRecord[] = [
      { storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 21.9, date: "2025-09-05" },
      { storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 22.9, date: "2025-09-21" },
      { storeId: CARREFOUR.id, storeName: CARREFOUR.name, unitPrice: 24.9, date: "2025-09-20" },
      { storeId: PAGUE_MENOS.id, storeName: PAGUE_MENOS.name, unitPrice: 27.9, date: "2025-09-17" },
    ];
    const result = compareProductPrices(records);
    // ordenado do mais barato para o mais caro, usando o preço mais recente de cada mercado
    expect(result.map((entry) => entry.storeName)).toEqual(["Bom Preço", "Carrefour", "Pague Menos"]);
    expect(result[0].price).toBe(22.9);
    expect(result[0].variationPercent).toBeCloseTo(4.57, 1); // alta frente aos 21,90 anteriores no mesmo mercado
    expect(result[1].variationPercent).toBeNull(); // Carrefour só tem um registro
  });

  it("works with a product available in a single market", () => {
    const records: StorePriceRecord[] = [{ storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 6.49, date: "2025-09-21" }];
    const result = compareProductPrices(records);
    expect(result).toHaveLength(1);
    expect(result[0].storeName).toBe("Bom Preço");
  });

  it("returns an empty array for a product with no purchase history, never invented prices", () => {
    expect(compareProductPrices([])).toEqual([]);
  });

  it("keeps both entries when two markets have the exact same price", () => {
    const records: StorePriceRecord[] = [
      { storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 20, date: "2025-09-21" },
      { storeId: CARREFOUR.id, storeName: CARREFOUR.name, unitPrice: 20, date: "2025-09-21" },
    ];
    expect(compareProductPrices(records).map((entry) => entry.price)).toEqual([20, 20]);
  });
});

describe("calculateBasketPrice", () => {
  const RICE = 1;
  const BEANS = 2;

  it("totals a complete basket per store", () => {
    const records: BasketPriceRecord[] = [
      { productId: RICE, storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 22.9, date: "2025-09-21" },
      { productId: BEANS, storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 6.49, date: "2025-09-21" },
    ];
    const result = calculateBasketPrice([RICE, BEANS], records);
    expect(result.find((r) => r.storeName === "Bom Preço")?.total).toBeCloseTo(22.9 + 6.49, 2);
  });

  it("marks a store as incomplete ('preço indisponível') instead of treating the missing item as free", () => {
    const records: BasketPriceRecord[] = [
      { productId: RICE, storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 22.9, date: "2025-09-21" },
      { productId: BEANS, storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 6.49, date: "2025-09-21" },
      { productId: RICE, storeId: CARREFOUR.id, storeName: CARREFOUR.name, unitPrice: 24.9, date: "2025-09-20" },
      // Carrefour não tem registro de feijão -> cesta incompleta lá.
    ];
    const result = calculateBasketPrice([RICE, BEANS], records);
    const carrefour = result.find((r) => r.storeName === "Carrefour");
    expect(carrefour?.total).toBeNull();
    expect(carrefour?.missingProductIds).toEqual([BEANS]);
  });

  it("returns an empty list for an empty basket", () => {
    expect(calculateBasketPrice([], [{ productId: RICE, storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 20, date: "2025-09-21" }])).toEqual([]);
  });

  it("handles a product with no purchase history anywhere: every store is incomplete", () => {
    const records: BasketPriceRecord[] = [{ productId: RICE, storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 22.9, date: "2025-09-21" }];
    const NEVER_BOUGHT = 999;
    const result = calculateBasketPrice([RICE, NEVER_BOUGHT], records);
    expect(result[0].total).toBeNull();
    expect(result[0].missingProductIds).toEqual([NEVER_BOUGHT]);
  });

  it("ranks equal totals without erroring", () => {
    const records: BasketPriceRecord[] = [
      { productId: RICE, storeId: BOM_PRECO.id, storeName: BOM_PRECO.name, unitPrice: 20, date: "2026-01-01" },
      { productId: RICE, storeId: CARREFOUR.id, storeName: CARREFOUR.name, unitPrice: 20, date: "2026-01-01" },
    ];
    expect(calculateBasketPrice([RICE], records).map((r) => r.total)).toEqual([20, 20]);
  });
});
