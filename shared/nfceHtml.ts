/**
 * Leitura dos itens de uma NFC-e a partir do HTML da página pública de consulta
 * da SEFAZ (a mesma que abre ao escanear o QR Code do cupom).
 *
 * Funções puras e sem dependências: rodam no servidor e nos testes.
 *
 * Estratégia (do mais ao menos estruturado):
 *  1. Tabela de itens guiada pelos CABEÇALHOS (Descrição, Qtde., Unid.,
 *     Vl. unid., Desconto, Vl. total). As colunas numéricas são lidas da direita
 *     para a esquerda, o que tolera `colspan` e a coluna "Item" separada ou não.
 *  2. Plano B por texto: linhas no formato "001 DESCRIÇÃO 0,474 KG 15,99 0,00 7,58".
 *
 * Limite: o layout varia entre estados. Este leitor foi desenhado a partir da
 * página do RN ("Visualizador Mobile NFC-e 3.00"); se a SEFAZ mudar o HTML, o
 * resultado volta como `no_items` com números de diagnóstico, nunca com dados
 * inventados.
 */

export type NfceItem = {
  seq: number | null;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discount: number;
  total: number;
};

export type NfceIssuer = {
  name: string | null;
  tradeName: string | null;
  cnpj: string | null;
  address: string | null;
};

export type NfceNote = {
  items: NfceItem[];
  issuer: NfceIssuer;
  /** Data de emissão em ISO (YYYY-MM-DD). */
  issuedDate: string | null;
  /** HH:MM ou HH:MM:SS. */
  issuedTime: string | null;
  number: string | null;
  series: string | null;
  accessKey: string | null;
  /** "Valor Total dos Produtos" informado na página. */
  totalProducts: number | null;
  totalPaid: number | null;
  paymentMethod: string | null;
  /** Soma dos totais dos itens lidos. */
  itemsSum: number;
  /** A soma dos itens bate com o total da página? null se a página não informa. */
  totalsMatch: boolean | null;
  /** Como os itens foram encontrados. */
  strategy: "table" | "text";
};

export type NfceHtmlDebug = { tables: number; rows: number; headerFound: boolean; textLines: number };

export type NfceHtmlResult =
  | { ok: true; note: NfceNote }
  | { ok: false; reason: "empty_html" | "no_items"; message: string; debug: NfceHtmlDebug };

/* ------------------------------------------------------------------ */
/* Validação da URL (evita que o servidor vire um proxy aberto)        */
/* ------------------------------------------------------------------ */

const HOST_KEYWORDS = /(^|[.-])(sefaz|sefin|sefa|sef|fazenda|svrs|dfe|nfe|nfce|set|sat)([.-]|$)/;

/** Só aceita páginas de órgãos fazendários (`*.gov.br` com termo de SEFAZ), sem credenciais nem portas atípicas. */
export function isAllowedNfceUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "80" && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  if (!host.endsWith(".gov.br")) return false;
  return HOST_KEYWORDS.test(host.slice(0, -".gov.br".length));
}

/* ------------------------------------------------------------------ */
/* Utilitários de texto                                                */
/* ------------------------------------------------------------------ */

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú",
  agrave: "à", Agrave: "À", acirc: "â", ecirc: "ê", ocirc: "ô",
  Acirc: "Â", Ecirc: "Ê", Ocirc: "Ô", atilde: "ã", otilde: "õ",
  Atilde: "Ã", Otilde: "Õ", ccedil: "ç", Ccedil: "Ç", uuml: "ü",
  ordm: "º", ordf: "ª", deg: "°",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[body] ?? whole;
  });
}

function cleanText(text: string): string {
  return decodeEntities(text).replace(/[\u00a0\s]+/g, " ").trim();
}

function stripTags(html: string): string {
  return cleanText(html.replace(/<[^>]*>/g, " "));
}

/** Minúsculas e sem acentos, para comparar cabeçalhos. */
function norm(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function removeNoise(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, " ");
}

/** Converte o HTML em linhas de texto (células da mesma linha separadas por espaço). */
export function htmlToLines(html: string): string[] {
  const text = removeNoise(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6]|table|section|ul|ol|thead|tbody)\s*>/gi, "\n")
    .replace(/<\/t[dh]\s*>/gi, " \t ")
    .replace(/<[^>]*>/g, " ");
  return decodeEntities(text)
    .split(/\n+/)
    .map((line) => line.replace(/[\u00a0\s]+/g, " ").trim())
    .filter(Boolean);
}

/** "1.234,56" -> 1234.56; "0,474" -> 0.474; retorna null se não for número. */
export function parseBRNumber(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(cleaned)) return null;
  const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estratégia 1: tabela guiada por cabeçalho                           */
/* ------------------------------------------------------------------ */

type Role = "qty" | "unit" | "unitPrice" | "discount" | "total";
const DEFAULT_TAIL: Role[] = ["qty", "unit", "unitPrice", "discount", "total"];

function extractRows(html: string): string[][] {
  const rows: string[][] = [];
  const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRe.exec(html))) {
    const cells: string[] = [];
    const cellRe = /<t([dh])\b[^>]*>([\s\S]*?)<\/t\1\s*>/gi;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRe.exec(rowMatch[1]))) cells.push(stripTags(cellMatch[2]));
    if (cells.length) rows.push(cells);
  }
  return rows;
}

function classifyHeader(text: string): Role | "desc" | null {
  const t = norm(text);
  if (/^(qtd|qtde|quant|quantidade)\b/.test(t)) return "qty";
  if (/(vl|valor|preco)\.?\s*(unit|unid)/.test(t) || /^unit(ario)?\b/.test(t)) return "unitPrice";
  if (/^(un|und|unid|unidade)\.?$/.test(t)) return "unit";
  if (/^desc(onto|ontos)?\.?$/.test(t)) return "discount";
  if (/(vl|valor)\.?\s*total/.test(t) || t === "total") return "total";
  if (/descri|produto|nome/.test(t)) return "desc";
  return null;
}

type HeaderInfo = { tail: Role[]; usable: boolean };

function readHeader(cells: string[]): HeaderInfo | null {
  const roles = cells.map(classifyHeader);
  if (!roles.includes("desc") && !cells.some((cell) => /descri/.test(norm(cell)))) return null;
  if (!roles.includes("qty") || !roles.includes("total")) return null;
  const tail = roles.filter((role): role is Role => role !== null && role !== "desc");
  return { tail, usable: tail.length >= 3 };
}

function parseTableRow(cells: string[], tail: Role[]): NfceItem | null {
  const n = cells.length;
  if (n < tail.length + 1) return null;

  const values: Partial<Record<Role, string>> = {};
  tail.forEach((role, index) => {
    values[role] = cells[n - tail.length + index];
  });

  const quantity = parseBRNumber(values.qty ?? "");
  const unitPrice = parseBRNumber(values.unitPrice ?? "");
  const total = parseBRNumber(values.total ?? "");
  if (quantity === null || unitPrice === null || total === null) return null;

  let lead = cells.slice(0, n - tail.length);
  let seq: number | null = null;
  if (lead.length >= 2 && /^\d{1,4}$/.test(lead[0])) {
    seq = Number(lead[0]);
    lead = lead.slice(1);
  }
  const description = lead.join(" ").trim();
  if (!description || /^\d+$/.test(description)) return null;

  return {
    seq,
    description,
    quantity,
    unit: (values.unit ?? "").trim() || "UN",
    unitPrice,
    discount: parseBRNumber(values.discount ?? "") ?? 0,
    total,
  };
}

function itemsFromTables(html: string): { items: NfceItem[]; rows: number; headerFound: boolean } {
  const rows = extractRows(removeNoise(html));
  const items: NfceItem[] = [];
  let tail: Role[] | null = null;
  let headerFound = false;

  for (const cells of rows) {
    const header = readHeader(cells);
    if (header) {
      headerFound = true;
      tail = header.usable ? header.tail : DEFAULT_TAIL;
      continue;
    }
    if (!tail) continue;
    const item = parseTableRow(cells, tail);
    if (item) items.push(item);
  }
  return { items, rows: rows.length, headerFound };
}

/* ------------------------------------------------------------------ */
/* Estratégia 2: linhas de texto                                       */
/* ------------------------------------------------------------------ */

const TEXT_ITEM =
  /^(?:(\d{1,4})\s+)?(.+?)\s+(\d[\d.]*,\d{1,4})\s+([A-Za-zÀ-ú]{1,5})\.?\s+(\d[\d.]*,\d{1,4})\s+(?:(\d[\d.]*,\d{2})\s+)?(\d[\d.]*,\d{2})$/;

function itemsFromText(lines: string[]): NfceItem[] {
  const items: NfceItem[] = [];
  for (const line of lines) {
    const match = TEXT_ITEM.exec(line.replace(/\t/g, " "));
    if (!match) continue;
    const quantity = parseBRNumber(match[3]);
    const unitPrice = parseBRNumber(match[5]);
    const total = parseBRNumber(match[7]);
    if (quantity === null || unitPrice === null || total === null) continue;
    items.push({
      seq: match[1] ? Number(match[1]) : null,
      description: match[2].trim(),
      quantity,
      unit: match[4].toUpperCase(),
      unitPrice,
      discount: match[6] ? parseBRNumber(match[6]) ?? 0 : 0,
      total,
    });
  }
  return items;
}

/* ------------------------------------------------------------------ */
/* Metadados da nota                                                   */
/* ------------------------------------------------------------------ */

function firstMatch(text: string, pattern: RegExp): string | null {
  const match = pattern.exec(text);
  return match && match[1] ? match[1].trim() : null;
}

function parseMeta(lines: string[]): Omit<NfceNote, "items" | "itemsSum" | "totalsMatch" | "strategy"> {
  const flat = lines.map((line) => line.replace(/\t/g, " ").replace(/\s+/g, " ")).join("\n");

  const cnpjRaw = firstMatch(flat, /CNPJ:?\s*([0-9A-Za-z./-]{14,18})/i);
  const cnpj = cnpjRaw ? cnpjRaw.replace(/[./-]/g, "").toUpperCase() : null;

  const dateMatch = /Data de Emiss[ãa]o:?\s*(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}(?::\d{2})?))?/i.exec(flat);

  const keyBlock = /CHAVE DE ACESSO[^\n]*\n?\s*([0-9A-Za-z ]{44,70})/i.exec(flat);
  let accessKey: string | null = null;
  if (keyBlock) {
    const compact = keyBlock[1].replace(/\s+/g, "").toUpperCase();
    if (/^[0-9]{6}[A-Z0-9]{12}[0-9]{26}/.test(compact)) accessKey = compact.slice(0, 44);
  }

  const numberSeries = /N[ÚU]MERO:?\s*(\d+)\s*S[ÉE]RIE:?\s*(\d+)/i.exec(flat);
  const money = (label: RegExp) => {
    const raw = firstMatch(flat, label);
    return raw ? parseBRNumber(raw) : null;
  };

  const payment = firstMatch(flat, /Forma(?: de)? Pagamento:?[ \t]*([^\n\d][^\n]*?)(?:[ \t]+\d[\d.]*,\d{2})?(?:\n|$)/i);

  return {
    issuer: {
      name: firstMatch(flat, /RAZ[ÃA]O SOCIAL:?\s*([^\n]+)/i),
      tradeName: firstMatch(flat, /NOME FANTASIA:?\s*([^\n]+)/i),
      cnpj,
      address: firstMatch(flat, /ENDERE[ÇC]O:?\s*([^\n]+)/i),
    },
    issuedDate: dateMatch ? `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}` : null,
    issuedTime: dateMatch?.[4] ?? null,
    number: numberSeries?.[1] ?? null,
    series: numberSeries?.[2] ?? null,
    accessKey,
    totalProducts: money(/Valor Total dos Produtos(?:\s*\(R\$\))?:?\s*([\d.]+,\d{2})/i),
    totalPaid: money(/Valor Pago(?:\s*\(R\$\))?:?\s*([\d.]+,\d{2})/i),
    paymentMethod: payment ? payment.replace(/\s+/g, " ").trim() : null,
  };
}

/* ------------------------------------------------------------------ */
/* API                                                                  */
/* ------------------------------------------------------------------ */

export function parseNfceHtml(html: string): NfceHtmlResult {
  const emptyDebug: NfceHtmlDebug = { tables: 0, rows: 0, headerFound: false, textLines: 0 };
  if (!html || !html.trim()) {
    return { ok: false, reason: "empty_html", message: "A página da nota veio vazia.", debug: emptyDebug };
  }

  const lines = htmlToLines(html);
  const tableResult = itemsFromTables(html);
  const debug: NfceHtmlDebug = {
    tables: (html.match(/<table\b/gi) ?? []).length,
    rows: tableResult.rows,
    headerFound: tableResult.headerFound,
    textLines: lines.length,
  };

  let items = tableResult.items;
  let strategy: NfceNote["strategy"] = "table";
  if (items.length === 0) {
    items = itemsFromText(lines);
    strategy = "text";
  }

  if (items.length === 0) {
    return {
      ok: false,
      reason: "no_items",
      message:
        "A página da nota abriu, mas não consegui localizar a lista de itens. O layout dessa SEFAZ pode ser diferente do esperado, ou a página exige verificação (captcha).",
      debug,
    };
  }

  const meta = parseMeta(lines);
  const itemsSum = round2(items.reduce((sum, item) => sum + item.total, 0));
  const totalsMatch = meta.totalProducts === null ? null : Math.abs(itemsSum - meta.totalProducts) < 0.015;

  return { ok: true, note: { ...meta, items, itemsSum, totalsMatch, strategy } };
}
