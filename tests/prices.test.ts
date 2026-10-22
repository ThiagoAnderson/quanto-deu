import { describe, expect, it } from "vitest";
import {
  calculateItemSubtotal,
  calculatePurchaseTotal,
  getAveragePrice,
  getHighestPrice,
  getLastPrice,
  getLowestPrice,
  getPriceVariation,
  lowestOffer,
  orderOffersByPrice,
  priceChangePercentage,
} from "../lib/prices";

describe("price comparison helpers", () => {
  const offers = [
    { store: "Carrefour", price: 24.9, date: "21/09" },
    { store: "Bom Preço", price: 22.9, date: "21/09" },
    { store: "Pague Menos", price: 27.9, date: "21/09" },
  ];

  it("orders offers from lowest to highest without mutating the input", () => {
    const sorted = orderOffersByPrice(offers);
    expect(sorted.map(offer => offer.store)).toEqual(["Bom Preço", "Carrefour", "Pague Menos"]);
    expect(offers[0].store).toBe("Carrefour");
  });

  it("returns the lowest offer and handles empty input", () => {
    expect(lowestOffer(offers)?.price).toBe(22.9);
    expect(lowestOffer([])).toBeUndefined();
  });

  it("calculates price changes relative to the previous purchase", () => {
    expect(priceChangePercentage(22, 20)).toBe(10);
    expect(priceChangePercentage(18, 20)).toBe(-10);
    expect(priceChangePercentage(18)).toBeNull();
    expect(priceChangePercentage(18, 0)).toBeNull();
  });
});

describe("purchase item calculations", () => {
  it("calculates a line item subtotal from quantity and unit price", () => {
    expect(calculateItemSubtotal({ quantity: 2, unitPrice: 4.5 })).toBe(9);
    expect(calculateItemSubtotal({ quantity: 1.5, unitPrice: 3.33 })).toBe(5);
  });

  it("sums line items into a purchase total", () => {
    const items = [
      { quantity: 2, unitPrice: 4.5 },
      { quantity: 1, unitPrice: 10 },
    ];
    expect(calculatePurchaseTotal(items)).toBe(19);
    expect(calculatePurchaseTotal([])).toBe(0);
  });
});

describe("real price history statistics", () => {
  const records = [
    { unitPrice: 22.9, date: "2025-09-21" },
    { unitPrice: 21.9, date: "2025-08-12" },
    { unitPrice: 21.7, date: "2025-09-12" },
  ];

  it("finds the price paid in the most recent purchase", () => {
    expect(getLastPrice(records)).toBe(22.9);
    expect(getLastPrice([])).toBeUndefined();
  });

  it("finds the lowest and highest prices actually paid", () => {
    expect(getLowestPrice(records)).toBe(21.7);
    expect(getHighestPrice(records)).toBe(22.9);
    expect(getLowestPrice([])).toBeUndefined();
    expect(getHighestPrice([])).toBeUndefined();
  });

  it("calculates the average of the prices actually paid", () => {
    expect(getAveragePrice(records)).toBeCloseTo(22.17, 2);
    expect(getAveragePrice([])).toBeUndefined();
  });

  it("calculates variation between the two most recent purchases", () => {
    // ordenado por data: 21.7 (12/09) -> 22.9 (21/09)
    expect(getPriceVariation(records)).toBeCloseTo(5.53, 1);
    expect(getPriceVariation([{ unitPrice: 10, date: "2025-01-01" }])).toBeNull();
    expect(getPriceVariation([])).toBeNull();
  });
});
