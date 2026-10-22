import { describe, expect, it } from "vitest";
import {
  calculateAveragePurchase,
  calculateAverageProductPrice,
  calculateMonthlySpending,
  calculatePotentialSavings,
  countDistinctStores,
  findBiggestPriceMovers,
  findGlobalPriceExtremes,
} from "../lib/prices";

describe("calculateMonthlySpending", () => {
  it("groups real purchases by month, oldest first", () => {
    const result = calculateMonthlySpending([
      { id: 1, storeId: 1, date: "2025-09-05T12:00:00.000Z", total: 50 },
      { id: 2, storeId: 1, date: "2025-09-21T12:00:00.000Z", total: 30 },
      { id: 3, storeId: 2, date: "2025-08-12T12:00:00.000Z", total: 20 },
    ]);
    expect(result).toEqual([
      { month: "2025-08", label: "ago", total: 20, purchaseCount: 1 },
      { month: "2025-09", label: "set", total: 80, purchaseCount: 2 },
    ]);
  });

  it("returns an empty list when there are no purchases", () => {
    expect(calculateMonthlySpending([])).toEqual([]);
  });

  it("ignores rows with an unparsable date instead of throwing", () => {
    const result = calculateMonthlySpending([{ id: 1, storeId: 1, date: "not-a-date", total: 10 }]);
    expect(result).toEqual([]);
  });
});

describe("calculateAveragePurchase", () => {
  it("averages the total of real purchases", () => {
    expect(calculateAveragePurchase([{ total: 50 }, { total: 30 }, { total: 40 }])).toBe(40);
  });

  it("is undefined with no purchases — never a fabricated 0", () => {
    expect(calculateAveragePurchase([])).toBeUndefined();
  });
});

describe("calculateAverageProductPrice", () => {
  it("averages the unit prices actually paid", () => {
    const records = [
      { unitPrice: 20, date: "2025-09-01" },
      { unitPrice: 24, date: "2025-09-15" },
    ];
    expect(calculateAverageProductPrice(records)).toBe(22);
  });

  it("is undefined for a product never purchased", () => {
    expect(calculateAverageProductPrice([])).toBeUndefined();
  });
});

describe("calculatePotentialSavings", () => {
  it("sums the gap between the price paid and the lowest ever seen, per product", () => {
    const result = calculatePotentialSavings([
      { productId: 1, paidPrice: 24.9, lowestKnownPrice: 20.9 },
      { productId: 2, paidPrice: 10, lowestKnownPrice: 10 }, // already the best price: no savings
    ]);
    expect(result.totalSavings).toBe(4);
    expect(result.perProduct).toEqual([{ productId: 1, savings: 4 }]);
  });

  it("is zero savings / empty list with no inputs", () => {
    expect(calculatePotentialSavings([])).toEqual({ totalSavings: 0, perProduct: [] });
  });
});

describe("findBiggestPriceMovers", () => {
  it("finds the biggest increase and the biggest decrease", () => {
    const entries = [
      { productId: 1, name: "Arroz", variationPercent: 8 },
      { productId: 2, name: "Feijão", variationPercent: -15 },
      { productId: 3, name: "Leite", variationPercent: 3 },
    ];
    const { biggestIncrease, biggestDecrease } = findBiggestPriceMovers(entries);
    expect(biggestIncrease?.productId).toBe(1);
    expect(biggestDecrease?.productId).toBe(2);
  });

  it("returns undefined movers when there is not enough data", () => {
    expect(findBiggestPriceMovers([])).toEqual({ biggestIncrease: undefined, biggestDecrease: undefined });
  });
});

describe("countDistinctStores", () => {
  it("counts unique markets used across purchases", () => {
    expect(countDistinctStores([{ storeId: 1 }, { storeId: 2 }, { storeId: 1 }])).toBe(2);
  });

  it("is zero with no purchases", () => {
    expect(countDistinctStores([])).toBe(0);
  });
});

describe("findGlobalPriceExtremes", () => {
  it("finds the cheapest and priciest item ever paid, across all products", () => {
    const records = [
      { productId: 1, productName: "Arroz", storeName: "Bom Preço", unitPrice: 22.9, date: "2025-09-21" },
      { productId: 2, productName: "Tomate", storeName: "Carrefour", unitPrice: 3.49, date: "2025-09-20" },
      { productId: 3, productName: "Óleo", storeName: "Pague Menos", unitPrice: 7.99, date: "2025-09-17" },
    ];
    const { lowest, highest } = findGlobalPriceExtremes(records);
    expect(lowest?.productName).toBe("Tomate");
    expect(highest?.productName).toBe("Arroz");
  });

  it("is empty with no purchases yet — the dashboard should show an empty state, not R$ 0,00", () => {
    expect(findGlobalPriceExtremes([])).toEqual({});
  });
});
