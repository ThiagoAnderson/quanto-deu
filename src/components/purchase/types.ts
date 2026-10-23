/** Um item em edição no formulário de nova compra (antes de virar PurchaseItemRecord). */
export type PurchaseItemDraft = {
  /** Chave local estável para a lista (React key) — não é o id do produto. */
  key: string;
  /** Preenchido quando o usuário escolheu um produto já existente da lista. */
  productId?: number;
  productName: string;
  /** Preenchido ao escanear/digitar um código para um produto que ainda não existe (vira o barcode do produto criado ao salvar). */
  barcode?: string;
  /** Dados preenchidos automaticamente após a leitura (viram o cadastro do produto novo ao salvar). */
  category?: string;
  brand?: string;
  packageSize?: string;
  unit?: string;
  /** Texto bruto digitado (aceita vírgula); convertido para número só na validação/salvamento. */
  quantity: string;
  unitPrice: string;
};

export type PurchaseItemErrors = {
  productName?: string;
  quantity?: string;
  unitPrice?: string;
};

export function parseLocaleNumber(value: string): number {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  return Number(normalized);
}

export function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function itemSubtotal(item: PurchaseItemDraft): number {
  const quantity = parseLocaleNumber(item.quantity);
  const unitPrice = parseLocaleNumber(item.unitPrice);
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  return Math.round(quantity * unitPrice * 100) / 100;
}

export function makeEmptyItem(): PurchaseItemDraft {
  return { key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, productName: "", quantity: "1", unitPrice: "" };
}
