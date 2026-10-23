import { describe, expect, it } from "vitest";
import type { ProductRecord, PurchaseRecord } from "../src/data/repository";
import {
  buildLastPriceMap,
  formatPriceField,
  parsePriceValue,
  parseProductPayload,
  resolveScan,
} from "../src/lib/productLookup";

const ARROZ: ProductRecord = { id: 1, name: "Arroz 5kg", barcode: "7894900011517" };
const ZERO_LEFT: ProductRecord = { id: 2, name: "Produto zero", barcode: "0012345678905" };

const purchase = (id: number, date: string, items: [number, number][]): PurchaseRecord => ({
  id,
  storeId: 1,
  date,
  total: 0,
  items: items.map(([productId, unitPrice], index) => ({ id: id * 10 + index, productId, quantity: 1, unitPrice, total: unitPrice })),
});

describe("parsePriceValue", () => {
  it("aceita vírgula, ponto, milhar e R$", () => {
    expect(parsePriceValue("4,99")).toBe(4.99);
    expect(parsePriceValue("4.99")).toBe(4.99);
    expect(parsePriceValue("1.234,50")).toBe(1234.5);
    expect(parsePriceValue("R$ 7,5")).toBe(7.5);
    expect(parsePriceValue(3)).toBe(3);
  });
  it("rejeita inválido e negativo", () => {
    expect(parsePriceValue("abc")).toBeUndefined();
    expect(parsePriceValue("")).toBeUndefined();
    expect(parsePriceValue(-1)).toBeUndefined();
    expect(parsePriceValue(null)).toBeUndefined();
  });
});

describe("parseProductPayload", () => {
  it("lê JSON com chaves em português", () => {
    const data = parseProductPayload('{"ean":"7894900011517","nome":"Coca-Cola 2L","preco":"9,49","categoria":"Bebidas","marca":"Coca-Cola"}');
    expect(data).toEqual({
      name: "Coca-Cola 2L",
      barcode: "7894900011517",
      brand: "Coca-Cola",
      category: "Bebidas",
      packageSize: undefined,
      unit: undefined,
      price: 9.49,
    });
  });
  it("descarta código inválido mas mantém o resto", () => {
    const data = parseProductPayload('{"barcode":"7894900011518","name":"Feijão","price":8}');
    expect(data?.barcode).toBeUndefined();
    expect(data?.name).toBe("Feijão");
    expect(data?.price).toBe(8);
  });
  it("retorna null para não-JSON, array, ou sem nome nem código", () => {
    expect(parseProductPayload("7894900011517")).toBeNull();
    expect(parseProductPayload("{quebrado")).toBeNull();
    expect(parseProductPayload("[1,2]")).toBeNull();
    expect(parseProductPayload('{"price":3}')).toBeNull();
  });
  it("não aceita URL de nota fiscal como payload", () => {
    expect(parseProductPayload("https://nfce.sefaz.pe.gov.br/?p=123")).toBeNull();
  });
});

describe("buildLastPriceMap", () => {
  it("usa a compra mais recente por produto", () => {
    const map = buildLastPriceMap([
      purchase(1, "2026-01-10T12:00:00Z", [[1, 20]]),
      purchase(2, "2026-03-05T12:00:00Z", [[1, 24.9], [2, 5]]),
      purchase(3, "2026-02-01T12:00:00Z", [[1, 22]]),
    ]);
    expect(map[1]).toBe(24.9);
    expect(map[2]).toBe(5);
  });
  it("empate de data: vence a compra de maior id", () => {
    const map = buildLastPriceMap([purchase(1, "2026-01-10T12:00:00Z", [[1, 10]]), purchase(2, "2026-01-10T12:00:00Z", [[1, 11]])]);
    expect(map[1]).toBe(11);
  });
  it("ignora datas inválidas", () => {
    expect(buildLastPriceMap([purchase(1, "não é data", [[1, 10]])])).toEqual({});
  });
});

describe("resolveScan", () => {
  const context = { products: [ARROZ, ZERO_LEFT], lastPrices: { 1: 24.9 } };

  it("código cadastrado: devolve o produto e o último preço", () => {
    expect(resolveScan("7894900011517", context)).toEqual({ kind: "known", product: ARROZ, price: 24.9, priceSource: "history" });
  });
  it("código cadastrado sem histórico: sem preço", () => {
    const result = resolveScan("0012345678905", context);
    expect(result).toEqual({ kind: "known", product: ZERO_LEFT, price: undefined, priceSource: undefined });
  });
  it("preserva zero à esquerda na comparação", () => {
    expect(resolveScan("0012345678905", context).kind).toBe("known");
  });
  it("código válido mas novo: unknown", () => {
    expect(resolveScan("40170725", context)).toEqual({ kind: "unknown", barcode: "40170725" });
  });
  it("código com dígito verificador errado: invalid", () => {
    expect(resolveScan("7894900011518", context)).toEqual({ kind: "invalid" });
  });
  it("URL/texto qualquer não vira código de barras", () => {
    expect(resolveScan("https://exemplo.com/p/7894900011517", context)).toEqual({ kind: "invalid" });
  });
  it("QR JSON de produto novo: payload sem rede", () => {
    const result = resolveScan('{"nome":"Sabão em pó 1kg","preco":12.5,"categoria":"Limpeza"}', context);
    expect(result.kind).toBe("payload");
    if (result.kind === "payload") expect(result.data).toMatchObject({ name: "Sabão em pó 1kg", price: 12.5, category: "Limpeza" });
  });
  it("QR JSON de produto já cadastrado: usa o catálogo e o preço do QR vence o histórico", () => {
    const result = resolveScan('{"barcode":"7894900011517","name":"qualquer","price":"26,00"}', context);
    expect(result).toEqual({ kind: "known", product: ARROZ, price: 26, priceSource: "payload" });
  });
});

describe("formatPriceField", () => {
  it("usa vírgula e duas casas", () => {
    expect(formatPriceField(4.5)).toBe("4,50");
    expect(formatPriceField(1234)).toBe("1234,00");
  });
});
