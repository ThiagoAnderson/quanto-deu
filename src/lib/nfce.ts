/**
 * Leitura do QR Code / chave de acesso de NFC-e (modelo 65) e NF-e (modelo 55).
 *
 * Funções puras, sem dependência de React Native, para poderem ser testadas.
 *
 * Estrutura da chave de acesso (44 posições):
 *   cUF(2) AAMM(4) CNPJ(14) mod(2) série(3) nNF(9) tpEmis(1) cNF(8) DV(1)
 *
 * Desde jul/2026 o CNPJ pode ser alfanumérico (NT Conjunta 2025.001), logo a
 * chave segue [0-9]{6}[A-Z0-9]{12}[0-9]{26} e o DV usa módulo 11 com o valor
 * ASCII do caractere menos 48 (para dígitos, equivale ao valor do próprio
 * dígito, mantendo compatibilidade com as chaves antigas).
 *
 * Limite deste módulo: ele identifica a nota (UF, emissor, mês, número), mas
 * NÃO obtém os itens. Os itens ficam no portal da SEFAZ de cada estado.
 */

export const UF_BY_CODE: Record<string, string> = {
  "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP",
  "17": "TO", "21": "MA", "22": "PI", "23": "CE", "24": "RN", "25": "PB",
  "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES",
  "33": "RJ", "35": "SP", "41": "PR", "42": "SC", "43": "RS", "50": "MS",
  "51": "MT", "52": "GO", "53": "DF",
};

const KEY_PATTERN = /^[0-9]{6}[A-Z0-9]{12}[0-9]{26}$/;
/** Procura uma chave dentro de um texto maior, exigindo limites de token. */
const KEY_IN_TEXT = /(?:^|[^A-Z0-9])(?:NFE|CFE)?([0-9]{6}[A-Z0-9]{12}[0-9]{26})(?![A-Z0-9])/;

export type NfceErrorReason =
  | "empty"
  | "no_key"
  | "bad_check_digit"
  | "unsupported_model"
  | "invalid_fields";

export type NfceInfo = {
  /** Chave de acesso com 44 posições (maiúsculas). */
  key: string;
  ufCode: string;
  uf: string;
  year: number;
  /** 1–12. A chave só informa o mês de emissão, não o dia. */
  month: number;
  /** 14 caracteres (alfanumérico a partir de jul/2026), sem máscara. */
  cnpj: string;
  model: "65" | "55";
  modelLabel: "NFC-e" | "NF-e";
  series: number;
  number: number;
  /** URL de consulta, quando o QR trazia uma URL http(s). */
  url: string | null;
};

export type NfceParseResult =
  | { ok: true; info: NfceInfo }
  | { ok: false; reason: NfceErrorReason; message: string };

/** Dígito verificador (módulo 11, pesos 2..9 da direita p/ esquerda, ASCII−48). */
export function computeAccessKeyDv(body43: string): number {
  let weight = 2;
  let sum = 0;
  for (let i = body43.length - 1; i >= 0; i--) {
    sum += (body43.charCodeAt(i) - 48) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

export function isValidAccessKey(key: string): boolean {
  if (!KEY_PATTERN.test(key)) return false;
  return computeAccessKeyDv(key.slice(0, 43)) === Number(key[43]);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function isHttpUrl(text: string): boolean {
  return /^https?:\/\//i.test(text);
}

/**
 * Extrai o candidato a chave de acesso do conteúdo lido.
 * Aceita: URL com ?p=CHAVE|..., ?chNFe=CHAVE, ?chave=CHAVE, a chave pura
 * (com ou sem espaços/pontos/hífens) e a chave embutida em outro texto.
 */
export function extractAccessKeyCandidate(content: string): string | null {
  const raw = content.trim();
  if (!raw) return null;

  if (isHttpUrl(raw)) {
    const match = /[?&#](?:chNFe|chave|p)=([^&#]*)/i.exec(raw);
    if (match) {
      const value = safeDecode(match[1]).split("|")[0].trim().toUpperCase();
      const stripped = value.replace(/^NFE/, "");
      if (KEY_PATTERN.test(stripped)) return stripped;
    }
  } else {
    const compact = raw.replace(/[\s.\-]/g, "").toUpperCase().replace(/^(NFE|CFE)/, "");
    if (KEY_PATTERN.test(compact)) return compact;
  }

  const inText = KEY_IN_TEXT.exec(safeDecode(raw).toUpperCase());
  return inText ? inText[1] : null;
}

export function formatCnpj(cnpj: string): string {
  if (cnpj.length !== 14) return cnpj;
  return `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}`;
}

export function parseNfceQr(content: string): NfceParseResult {
  if (!content || !content.trim()) {
    return { ok: false, reason: "empty", message: "Nenhum conteúdo foi lido." };
  }

  const key = extractAccessKeyCandidate(content);
  if (!key) {
    return {
      ok: false,
      reason: "no_key",
      message:
        "Este QR Code não contém uma chave de acesso de nota fiscal. Confira se é o QR Code da NFC-e (geralmente no rodapé do cupom).",
    };
  }

  if (!isValidAccessKey(key)) {
    return {
      ok: false,
      reason: "bad_check_digit",
      message:
        "A chave lida parece incompleta ou corrompida. Aproxime a câmera, melhore a iluminação ou digite a chave impressa na nota.",
    };
  }

  const ufCode = key.slice(0, 2);
  const uf = UF_BY_CODE[ufCode];
  const year = 2000 + Number(key.slice(2, 4));
  const month = Number(key.slice(4, 6));
  const model = key.slice(20, 22);

  if (model !== "65" && model !== "55") {
    return {
      ok: false,
      reason: "unsupported_model",
      message: "Este documento fiscal não é uma NFC-e nem uma NF-e.",
    };
  }

  if (!uf || month < 1 || month > 12) {
    return {
      ok: false,
      reason: "invalid_fields",
      message: "A chave tem estado ou mês de emissão inválidos.",
    };
  }

  return {
    ok: true,
    info: {
      key,
      ufCode,
      uf,
      year,
      month,
      cnpj: key.slice(6, 20),
      model,
      modelLabel: model === "65" ? "NFC-e" : "NF-e",
      series: Number(key.slice(22, 25)),
      number: Number(key.slice(25, 34)),
      url: isHttpUrl(content.trim()) ? content.trim() : null,
    },
  };
}
