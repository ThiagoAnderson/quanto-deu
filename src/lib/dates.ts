/**
 * Helpers de data para a tela de registro de compra.
 *
 * A UI trabalha com o formato brasileiro (DD/MM/AAAA); `repository.ts`
 * guarda `date` como ISO 8601 (o backend usa `timestamp`). Estas funções
 * fazem a conversão nos dois sentidos e validam datas digitadas/selecionadas.
 */

export function todayBR(): string {
  return formatDateBR(new Date());
}

export function formatDateBR(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/** Converte DD/MM/AAAA para uma data real, ou `null` se a data não existir (ex.: 31/02/2026). */
export function parseDateBR(value: string): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day, 12, 0, 0);
  const isRealDate = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isRealDate ? date : null;
}

/** Converte DD/MM/AAAA para ISO 8601, para gravar via `repository.createPurchase`. */
export function dateBRToISO(value: string): string | null {
  const date = parseDateBR(value);
  return date ? date.toISOString() : null;
}
