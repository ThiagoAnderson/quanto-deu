import { describe, expect, it } from "vitest";
import { isAllowedNfceUrl, parseBRNumber, parseNfceHtml } from "../shared/nfceHtml";
import { formatQuantity, formatUnitPrice, mapUnit, noteToPurchase } from "../src/lib/nfceImport";
import { isValidAccessKey, parseNfceQr } from "../src/lib/nfce";

/**
 * ATENÇÃO: os HTMLs abaixo são RECONSTRUÇÕES a partir da captura de tela da
 * página real do RN (nfce.sefaz.rn.gov.br). Os DADOS são os da nota real; a
 * marcação HTML é inferida. Validar contra o HTML real quando disponível.
 */
const REAL_KEY = "24261008030363000505650330005743241008720508";

const META = `
  <div>GOVERNO DO ESTADO DO RIO GRANDE DO NORTE</div>
  <div>DANFE NFC-e - Documento Auxiliar da Nota Fiscal do Consumidor Eletr&ocirc;nica
    <b>N&Uacute;MERO: 574324 S&Eacute;RIE: 033</b></div>
  <div><b>Emitente:</b></div>
  <div>RAZ&Atilde;O SOCIAL: Supermercado Nordestao Ltda</div>
  <div>NOME FANTASIA: RN-Nordestao Petropolis Loja 05</div>
  <div>CNPJ: 08.030.363/0005-05 | IE: 20.058.873-7</div>
  <div>ENDERE&Ccedil;O: Rua Trairi, 342, 0, PETROPOLIS, Natal, RN, 59020-150</div>
  <div>Destinat&aacute;rio: CONSUMIDOR N&Atilde;O IDENTIFICADO</div>`;

const TOTALS = `
  <table>
    <tr><td>Valor Total dos Produtos (R$)</td><td>12,97</td></tr>
    <tr><td>Valor Descontos (R$)</td><td>0,00</td></tr>
    <tr><td>Valor Pago (R$)</td><td>12,97</td></tr>
    <tr><td>Forma Pagamento</td><td>Dinheiro</td></tr>
  </table>
  <div><b>CHAVE DE ACESSO NFC-e</b><br>2426100803036300050565033000574324100872 0508<br>
  Data de Emiss&atilde;o: 22/10/2026 18:37:20<br>Data de Autoriza&ccedil;&atilde;o: 22/10/2026 18:44:49</div>`;

const ROWS = `
  <tr><td>001</td><td>PAO FRANCES FAB PROPRIA KG</td><td>0,474</td><td>KG</td><td>15,99</td><td>0,00</td><td>7,58</td></tr>
  <tr><td>002</td><td>AGUA COCO AQUA COCO GF 300ML</td><td>1,0</td><td>UN</td><td>5,39</td><td>0,00</td><td>5,39</td></tr>`;

// Variante 1: cabeçalho com "Item Descrição" em UMA célula (6) e linhas com 7 células
const HTML_MERGED_HEADER = `<html><body>${META}
  <table><tr><th>Item Descri&ccedil;&atilde;o</th><th>Qtde.</th><th>Unid.</th><th>Vl. unid.</th><th>Desconto</th><th>Vl. total</th></tr>${ROWS}</table>
  ${TOTALS}</body></html>`;

// Variante 2: cabeçalho com colspan e células separadas
const HTML_SPLIT_HEADER = `<html><body>${META}
  <table><thead><tr><th>Item</th><th>Descri&ccedil;&atilde;o</th><th>Qtde.</th><th>Unid.</th><th>Vl.<br>unid.</th><th>Desconto</th><th>Vl.<br>total</th></tr></thead>
  <tbody>${ROWS}</tbody></table>${TOTALS}</body></html>`;

// Variante 3: sem <table>; cada item em uma linha de texto
const HTML_TEXT_ONLY = `<html><body>${META}
  <div>001 PAO FRANCES FAB PROPRIA KG 0,474 KG 15,99 0,00 7,58</div>
  <div>002 AGUA COCO AQUA COCO GF 300ML 1,0 UN 5,39 0,00 5,39</div>
  ${TOTALS}</body></html>`;

describe("chave real da nota do RN", () => {
  it("passa na validação do dígito verificador (caso do mundo real)", () => {
    expect(isValidAccessKey(REAL_KEY)).toBe(true);
    const qr = parseNfceQr(`https://nfce.sefaz.rn.gov.br/portalDFE/NFCe/x?p=${REAL_KEY}|2|1|1|HASH`);
    expect(qr.ok).toBe(true);
    if (qr.ok) expect(qr.info).toMatchObject({ uf: "RN", month: 10, year: 2026, cnpj: "08030363000505", series: 33, number: 574324 });
  });
});

describe.each([
  ["cabeçalho mesclado", HTML_MERGED_HEADER, "table"],
  ["cabeçalho separado", HTML_SPLIT_HEADER, "table"],
  ["somente texto", HTML_TEXT_ONLY, "text"],
])("parseNfceHtml (%s)", (_name, html, strategy) => {
  const result = parseNfceHtml(html);

  it("lê os dois itens com quantidade, unidade e preços", () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.note.strategy).toBe(strategy);
    expect(result.note.items).toHaveLength(2);
    expect(result.note.items[0]).toMatchObject({
      seq: 1, description: "PAO FRANCES FAB PROPRIA KG", quantity: 0.474, unit: "KG", unitPrice: 15.99, discount: 0, total: 7.58,
    });
    expect(result.note.items[1]).toMatchObject({
      seq: 2, description: "AGUA COCO AQUA COCO GF 300ML", quantity: 1, unit: "UN", unitPrice: 5.39, total: 5.39,
    });
  });

  it("lê emitente, data, número e totais, e confere a soma", () => {
    if (!result.ok) throw new Error("falhou");
    expect(result.note.issuer).toMatchObject({
      name: "Supermercado Nordestao Ltda",
      tradeName: "RN-Nordestao Petropolis Loja 05",
      cnpj: "08030363000505",
    });
    expect(result.note.issuer.address).toContain("Rua Trairi");
    expect(result.note).toMatchObject({
      issuedDate: "2026-10-22", issuedTime: "18:37:20", number: "574324", series: "033",
      accessKey: REAL_KEY, totalProducts: 12.97, totalPaid: 12.97, itemsSum: 12.97, totalsMatch: true,
    });
    expect(result.note.paymentMethod).toBe("Dinheiro");
  });
});

describe("parseNfceHtml (falhas)", () => {
  it("devolve no_items com diagnóstico, sem inventar dados", () => {
    const result = parseNfceHtml("<html><body><p>Consulta indisponível</p><table><tr><td>x</td></tr></table></body></html>");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("no_items");
      expect(result.debug).toMatchObject({ tables: 1, rows: 1, headerFound: false });
    }
  });

  it("html vazio", () => {
    expect(parseNfceHtml("  ")).toMatchObject({ ok: false, reason: "empty_html" });
  });

  it("sinaliza quando a soma dos itens não bate com o total da página", () => {
    const html = HTML_MERGED_HEADER.replace("<td>12,97</td></tr>\n    <tr><td>Valor Descontos", "<td>99,99</td></tr>\n    <tr><td>Valor Descontos");
    const result = parseNfceHtml(html);
    expect(result.ok && result.note.totalsMatch).toBe(false);
  });
});

describe("isAllowedNfceUrl", () => {
  it("aceita páginas de SEFAZ", () => {
    expect(isAllowedNfceUrl("https://nfce.sefaz.rn.gov.br/portalDFE/NFCe/x?p=1")).toBe(true);
    expect(isAllowedNfceUrl("http://nfce.sefaz.pe.gov.br/nfce/consulta?p=1")).toBe(true);
    expect(isAllowedNfceUrl("https://dfe-portal.svrs.rs.gov.br/NFCE/Consulta")).toBe(true);
    expect(isAllowedNfceUrl("https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica")).toBe(true);
  });

  it("recusa qualquer outro destino (anti-SSRF)", () => {
    for (const bad of [
      "https://google.com", "https://evil.com/nfce.sefaz.rn.gov.br", "https://nfce.sefaz.rn.gov.br.evil.com/",
      "http://169.254.169.254/latest/meta-data", "http://localhost:3000", "http://127.0.0.1/",
      "https://user:pass@nfce.sefaz.rn.gov.br/", "https://nfce.sefaz.rn.gov.br:8443/", "file:///etc/passwd",
      "ftp://nfce.sefaz.rn.gov.br/", "https://www.gov.br/", "nao é url", "",
    ]) expect(isAllowedNfceUrl(bad)).toBe(false);
  });
});

describe("noteToPurchase", () => {
  it("monta os campos do formulário com vírgula decimal", () => {
    const parsed = parseNfceHtml(HTML_MERGED_HEADER);
    if (!parsed.ok) throw new Error("falhou");
    const purchase = noteToPurchase(parsed.note);
    expect(purchase.storeName).toBe("RN-Nordestao Petropolis Loja 05");
    expect(purchase.dateBR).toBe("22/10/2026");
    expect(purchase.count).toBe(2);
    expect(purchase.totalsMatch).toBe(true);
    expect(purchase.items[0]).toEqual({ productName: "PAO FRANCES FAB PROPRIA KG", quantity: "0,474", unitPrice: "15,99", unit: "kg" });
    expect(purchase.items[1]).toEqual({ productName: "AGUA COCO AQUA COCO GF 300ML", quantity: "1", unitPrice: "5,39", unit: "unidade" });
  });

  it("aplica desconto ao preço unitário efetivo", () => {
    const parsed = parseNfceHtml(HTML_TEXT_ONLY.replace("2 UN 5,39 0,00 5,39", "x").replace("1,0 UN 5,39 0,00 5,39", "2,0 UN 5,00 1,00 9,00"));
    if (!parsed.ok) throw new Error("falhou");
    expect(noteToPurchase(parsed.note).items[1]).toMatchObject({ quantity: "2", unitPrice: "4,50" });
  });

  it("formatadores e unidades", () => {
    expect(parseBRNumber("1.234,56")).toBe(1234.56);
    expect(parseBRNumber("0,474")).toBe(0.474);
    expect(parseBRNumber("abc")).toBeNull();
    expect(formatQuantity(0.474)).toBe("0,474");
    expect(formatQuantity(2)).toBe("2");
    expect(formatUnitPrice(15.9)).toBe("15,90");
    expect(mapUnit("KG")).toBe("kg");
    expect(mapUnit("un")).toBe("unidade");
    expect(mapUnit("")).toBe("unidade");
  });
});
