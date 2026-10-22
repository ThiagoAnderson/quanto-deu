import { describe, expect, it } from "vitest";
import { barcodesMatch, getBarcodeType, isValidBarcode, normalizeBarcode } from "../src/lib/barcode";

describe("normalizeBarcode", () => {
  it("preserva zeros à esquerda", () => {
    expect(normalizeBarcode("00012345")).toBe("00012345");
  });
  it("remove caracteres não numéricos vindos do scanner/OCR", () => {
    expect(normalizeBarcode("789-4900-011517")).toBe("7894900011517");
  });
});

describe("isValidBarcode / getBarcodeType", () => {
  it("aceita EAN-13 válido", () => {
    expect(isValidBarcode("7894900011517")).toBe(true);
    expect(getBarcodeType("7894900011517")).toBe("EAN-13");
  });
  it("aceita EAN-8 válido", () => {
    expect(isValidBarcode("40170725")).toBe(true);
    expect(getBarcodeType("40170725")).toBe("EAN-8");
  });
  it("aceita UPC-A válido (12 dígitos)", () => {
    expect(isValidBarcode("036000291452")).toBe(true);
    expect(getBarcodeType("036000291452")).toBe("UPC-A");
  });
  it("rejeita dígito verificador incorreto", () => {
    expect(isValidBarcode("7894900011518")).toBe(false);
  });
  it("rejeita tamanho inválido", () => {
    expect(isValidBarcode("123")).toBe(false);
    expect(isValidBarcode("")).toBe(false);
  });
  it("código começando com zero continua válido quando o check digit bate", () => {
    // EAN-13 real que começa com 0: 0012345678905 (formato GTIN-13 a partir de UPC-A)
    expect(isValidBarcode("0012345678905")).toBe(true);
    expect(getBarcodeType("0012345678905")).toBe("EAN-13");
  });
});

describe("barcodesMatch", () => {
  it("compara códigos normalizados", () => {
    expect(barcodesMatch("7894900011517", "7894900011517")).toBe(true);
  });
  it("nunca casa dois códigos vazios", () => {
    expect(barcodesMatch("", "")).toBe(false);
  });
});
