/**
 * Utilidades de código de barras — puras, sem dependência de React Native,
 * para poderem ser testadas isoladamente (`tests/barcode.test.ts`).
 *
 * REGRA DE OURO: código de barras é sempre `string`. Nunca convertê-lo para
 * `number` em nenhum ponto do app — isso derruba zeros à esquerda (ex.:
 * "00012345" viraria 12345) e é a causa mais comum de "código não encontrado"
 * em apps de supermercado.
 */

export type BarcodeType = "EAN-13" | "EAN-8" | "UPC-A" | "DESCONHECIDO";

/** Remove tudo que não for dígito. Mantém zeros à esquerda (não usa Number()). */
export function normalizeBarcode(raw: string): string {
  return raw.replace(/\D/g, "");
}

function checkDigitValid(digits: string): boolean {
  // Algoritmo padrão EAN/UPC (mod 10), da direita para a esquerda,
  // multiplicando alternadamente por 3 e 1, sem contar o último dígito
  // (dígito verificador), que precisa bater com o calculado.
  const body = digits.slice(0, -1);
  const checkDigit = Number(digits[digits.length - 1]);
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? digit * 3 : digit;
  }
  const calculated = (10 - (sum % 10)) % 10;
  return calculated === checkDigit;
}

/**
 * Válido = 8, 12 ou 13 dígitos com dígito verificador correto. Aceitamos
 * também sequências de 8/12/13 dígitos com dígito verificador incorreto como
 * "formato reconhecido, mas inválido" via `getBarcodeType`, mas
 * `isValidBarcode` exige o check digit certo (evita salvar lixo de OCR/scan
 * ruim).
 */
export function isValidBarcode(raw: string): boolean {
  const digits = normalizeBarcode(raw);
  if (digits.length !== 8 && digits.length !== 12 && digits.length !== 13) return false;
  return checkDigitValid(digits);
}

export function getBarcodeType(raw: string): BarcodeType {
  const digits = normalizeBarcode(raw);
  if (digits.length === 13) return "EAN-13";
  if (digits.length === 12) return "UPC-A";
  if (digits.length === 8) return "EAN-8";
  return "DESCONHECIDO";
}

/** Tipos de código que a câmera deve tentar reconhecer (expo-camera). */
export const SCANNABLE_BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e"] as const;

/** Compara dois códigos já normalizados. */
export function barcodesMatch(a: string, b: string): boolean {
  return normalizeBarcode(a) === normalizeBarcode(b) && normalizeBarcode(a).length > 0;
}
