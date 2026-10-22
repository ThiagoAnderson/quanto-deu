import { describe, expect, it } from "vitest";
import {
  computeAccessKeyDv,
  extractAccessKeyCandidate,
  formatCnpj,
  isValidAccessKey,
  parseNfceQr,
} from "../src/lib/nfce";

/** Exemplo do Manual de Orientação do Contribuinte da NF-e (DV = 3). */
const KEY_MOC = "35080599999090910270550010000000015180051273";

/** Monta chave válida a partir do corpo de 43 posições. */
function withDv(body43: string): string {
  return body43 + String(computeAccessKeyDv(body43));
}

// RN (24), jul/2026, CNPJ numérico, modelo 65 (NFC-e), série 1, nº 12345
const KEY_NFCE = withDv("2426071234567800019065001000012345" + "1" + "12345678");
// CNPJ alfanumérico (a partir de jul/2026)
const KEY_ALFA = withDv("24260712ABC345000195" + "65001000000777" + "1" + "87654321");

describe("chave de acesso", () => {
  it("valida o exemplo oficial do MOC", () => {
    expect(computeAccessKeyDv(KEY_MOC.slice(0, 43))).toBe(3);
    expect(isValidAccessKey(KEY_MOC)).toBe(true);
  });

  it("rejeita DV errado e tamanho errado", () => {
    expect(isValidAccessKey(KEY_MOC.slice(0, 43) + "4")).toBe(false);
    expect(isValidAccessKey(KEY_MOC.slice(0, 42))).toBe(false);
  });

  it("aceita CNPJ alfanumérico", () => {
    expect(KEY_ALFA).toHaveLength(44);
    expect(isValidAccessKey(KEY_ALFA)).toBe(true);
    expect(isValidAccessKey(KEY_ALFA.slice(0, 43) + String((Number(KEY_ALFA[43]) + 1) % 10))).toBe(false);
  });
});

describe("extractAccessKeyCandidate", () => {
  it("lê o parâmetro p= (QR Code 2.0)", () => {
    const url = `https://www.exemplo.sefaz.gov.br/nfce/qrcode?p=${KEY_NFCE}|2|1|1|ABCDEF0123`;
    expect(extractAccessKeyCandidate(url)).toBe(KEY_NFCE);
  });

  it("lê p= com pipe codificado", () => {
    const url = `https://exemplo.gov.br/qr?p=${KEY_NFCE}%7C2%7C1%7C1%7CHASH`;
    expect(extractAccessKeyCandidate(url)).toBe(KEY_NFCE);
  });

  it("lê chNFe= e chave=", () => {
    expect(extractAccessKeyCandidate(`https://x.gov.br/c?chNFe=${KEY_NFCE}&tpAmb=1`)).toBe(KEY_NFCE);
    expect(extractAccessKeyCandidate(`https://x.gov.br/c?chave=${KEY_NFCE}`)).toBe(KEY_NFCE);
  });

  it("lê a chave pura, com espaços e com prefixo NFe", () => {
    expect(extractAccessKeyCandidate(KEY_NFCE)).toBe(KEY_NFCE);
    const spaced = KEY_NFCE.replace(/(.{4})/g, "$1 ").trim();
    expect(extractAccessKeyCandidate(spaced)).toBe(KEY_NFCE);
    expect(extractAccessKeyCandidate("NFe" + KEY_NFCE)).toBe(KEY_NFCE);
  });

  it("encontra a chave embutida em texto e retorna null sem chave", () => {
    expect(extractAccessKeyCandidate(`Chave: ${KEY_NFCE} consulte`)).toBe(KEY_NFCE);
    expect(extractAccessKeyCandidate("https://google.com/?q=oi")).toBeNull();
    expect(extractAccessKeyCandidate("7891000100103")).toBeNull();
    expect(extractAccessKeyCandidate("   ")).toBeNull();
  });
});

describe("parseNfceQr", () => {
  it("interpreta uma NFC-e do RN", () => {
    const url = `https://exemplo.set.rn.gov.br/nfce?p=${KEY_NFCE}|2|1|1|HASH`;
    const result = parseNfceQr(url);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.info).toMatchObject({
      uf: "RN", year: 2026, month: 7, cnpj: "12345678000190",
      model: "65", modelLabel: "NFC-e", series: 1, number: 12345, url,
    });
  });

  it("interpreta CNPJ alfanumérico", () => {
    const result = parseNfceQr(KEY_ALFA);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.cnpj).toBe("12ABC345000195");
      expect(result.info.url).toBeNull();
    }
  });

  it("explica cada falha", () => {
    expect(parseNfceQr("")).toMatchObject({ ok: false, reason: "empty" });
    expect(parseNfceQr("https://google.com")).toMatchObject({ ok: false, reason: "no_key" });
    const badDv = KEY_NFCE.slice(0, 43) + String((Number(KEY_NFCE[43]) + 1) % 10);
    expect(parseNfceQr(badDv)).toMatchObject({ ok: false, reason: "bad_check_digit" });
    expect(parseNfceQr(withDv(KEY_NFCE.slice(0, 20) + "57" + KEY_NFCE.slice(22, 43)))).toMatchObject({
      ok: false, reason: "unsupported_model",
    });
    expect(parseNfceQr(withDv("9926071234567800019065001000012345" + "1" + "12345678"))).toMatchObject({
      ok: false, reason: "invalid_fields",
    });
  });

  it("formata CNPJ", () => {
    expect(formatCnpj("12345678000190")).toBe("12.345.678/0001-90");
  });
});
