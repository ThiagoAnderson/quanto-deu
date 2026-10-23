import type { NfceNote } from "../../shared/nfceHtml";

/**
 * Converte a nota lida da SEFAZ nos campos do formulário de nova compra.
 * Funções puras (sem React), para poderem ser testadas.
 *
 * Atenção: o formulário usa texto no padrão brasileiro e o `parseLocaleNumber`
 * REMOVE pontos (milhar). Por isso quantidade e preço saem sempre com vírgula
 * decimal e nunca com ponto ("0,474", nunca "0.474", que viraria 474).
 */

export type ImportedItem = {
  productName: string;
  quantity: string;
  unitPrice: string;
  /** Unidade do produto no app (kg, unidade, litro...). */
  unit: string;
};

export type ImportedPurchase = {
  storeName: string | null;
  /** DD/MM/AAAA, como o formulário espera. */
  dateBR: string | null;
  items: ImportedItem[];
  count: number;
  itemsSum: number;
  /** null quando a página não trouxe o total para conferir. */
  totalsMatch: boolean | null;
};

const UNIT_MAP: Record<string, string> = {
  KG: "kg", KGS: "kg", G: "g", GR: "g",
  L: "litro", LT: "litro", LTS: "litro", ML: "ml",
  UN: "unidade", UND: "unidade", UNID: "unidade", PC: "unidade", PCT: "unidade", PÇ: "unidade",
  CX: "caixa", DZ: "dúzia", FD: "fardo",
};

export function mapUnit(raw: string): string {
  const key = raw.trim().toUpperCase().replace(/\.$/, "");
  if (!key) return "unidade";
  return UNIT_MAP[key] ?? key.toLowerCase();
}

/** 0.474 -> "0,474"; 1 -> "1"; 2.5 -> "2,5". Até 3 casas. */
export function formatQuantity(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded).replace(".", ",");
}

/** 5.39 -> "5,39"; 15.9 -> "15,90". Sempre 2 casas, como o banco guarda. */
export function formatUnitPrice(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2).replace(".", ",");
}

function toDateBR(iso: string | null): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null;
}

export function noteToPurchase(note: NfceNote): ImportedPurchase {
  const items: ImportedItem[] = note.items.map((item) => {
    // Se houve desconto, registra o preço unitário efetivamente pago.
    const paidUnit =
      item.discount > 0 && item.quantity > 0
        ? (item.quantity * item.unitPrice - item.discount) / item.quantity
        : item.unitPrice;
    const unitPrice = paidUnit > 0 ? paidUnit : item.quantity > 0 ? item.total / item.quantity : 0;

    return {
      productName: item.description.replace(/\s+/g, " ").trim(),
      quantity: formatQuantity(item.quantity),
      unitPrice: formatUnitPrice(unitPrice),
      unit: mapUnit(item.unit),
    };
  });

  return {
    storeName: note.issuer.tradeName || note.issuer.name || null,
    dateBR: toDateBR(note.issuedDate),
    items,
    count: items.length,
    itemsSum: note.itemsSum,
    totalsMatch: note.totalsMatch,
  };
}
