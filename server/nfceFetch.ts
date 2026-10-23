import { isAllowedNfceUrl, parseNfceHtml, type NfceHtmlResult } from "../shared/nfceHtml.js";

/**
 * Busca no servidor a página pública da NFC-e (o link do QR Code) e extrai os
 * itens. É feito no servidor porque o navegador não pode ler a página da SEFAZ
 * (CORS), e porque assim o app web e o nativo usam o mesmo caminho.
 *
 * Proteções (o servidor NÃO pode virar um proxy aberto):
 *  - só URLs de órgãos fazendários (`isAllowedNfceUrl`), validadas a cada redirecionamento;
 *  - no máximo 5 redirecionamentos, 15 s de prazo total e 2 MB de resposta;
 *  - os cookies de sessão do portal são repassados só durante esta consulta.
 */

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 2 * 1024 * 1024;
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

export type NfceFetchFailure = {
  ok: false;
  reason: "not_allowed" | "fetch_failed" | "timeout" | "too_large" | "empty_html" | "no_items";
  message: string;
  debug?: { status?: number; tables?: number; rows?: number; headerFound?: boolean; textLines?: number; host?: string };
};

export type NfceImportResult = NfceHtmlResult | NfceFetchFailure;

function decodeBody(bytes: Uint8Array, contentType: string | null): string {
  const headerCharset = /charset=([\w-]+)/i.exec(contentType ?? "")?.[1];
  const probe = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const metaCharset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(probe)?.[1];
  const label = (headerCharset ?? metaCharset ?? "utf-8").toLowerCase();
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function collectCookies(response: Response, jar: Map<string, string>) {
  const setCookies = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  for (const line of setCookies) {
    const pair = line.split(";")[0];
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
}

const CERT_CODES = new Set([
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_GET_ISSUER_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "CERT_HAS_EXPIRED",
  "ERR_TLS_CERT_ALTNAME_INVALID",
]);
const CONNECTION_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
  "UND_ERR_HEADERS_TIMEOUT",
]);

/**
 * Traduz uma falha de rede do `fetch` em um código e uma pista legível.
 * O `fetch` do Node esconde o motivo real em `error.cause.code`; sem isso toda
 * falha vira "não foi possível acessar", e fica impossível saber se é bloqueio
 * por região/IP, certificado do portal ou DNS. Nunca inclui a URL (ela contém
 * a chave da nota).
 */
export function describeNetworkError(error: unknown): { code: string; hint: string } {
  const err = error as { code?: string; message?: string; cause?: { code?: string; message?: string } };
  const code = err?.cause?.code ?? err?.code ?? "DESCONHECIDO";
  if (code === "ERR_TLS_CERT_ALTNAME_INVALID") {
    // Node informa o nome pedido e os nomes que o certificado cobre. São dados
    // públicos (não contêm a URL completa nem a chave da nota).
    const cause = (err?.cause ?? {}) as { host?: string; cert?: { subjectaltname?: string; subject?: { CN?: string } } };
    const asked = cause.host ? ` pedido: ${cause.host}` : "";
    const names = (cause.cert?.subjectaltname ?? cause.cert?.subject?.CN ?? "").replace(/DNS:/g, "").slice(0, 160);
    const covers = names ? `; o certificado vale para: ${names}` : "";
    return { code, hint: `o certificado do portal é de outro nome de site (${asked.trim() || "nome não informado"}${covers})` };
  }
  if (CERT_CODES.has(code)) {
    return { code, hint: "o servidor não reconheceu o certificado de segurança do portal" };
  }
  if (CONNECTION_CODES.has(code)) {
    return { code, hint: "o portal não aceitou a conexão do servidor (pode ser bloqueio por região ou por tipo de servidor)" };
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return { code, hint: "o endereço do portal não foi encontrado (DNS)" };
  }
  return { code, hint: "falha de conexão com o portal" };
}

async function fetchNfceHtmlOnce(
  rawUrl: string,
): Promise<{ ok: true; html: string; finalUrl: string } | NfceFetchFailure> {
  if (!isAllowedNfceUrl(rawUrl)) {
    return {
      ok: false,
      reason: "not_allowed",
      message: "Este link não é de uma página de consulta de nota fiscal de uma SEFAZ.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const jar = new Map<string, string>();
  let current = rawUrl;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const headers: Record<string, string> = {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "pt-BR,pt;q=0.9",
      };
      if (jar.size) headers.Cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");

      const response = await fetch(current, { headers, redirect: "manual", signal: controller.signal });
      collectCookies(response, jar);

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) break;
        const next = new URL(location, current).toString();
        if (!isAllowedNfceUrl(next)) {
          return { ok: false, reason: "not_allowed", message: "A SEFAZ redirecionou para um endereço não permitido." };
        }
        current = next;
        continue;
      }

      if (!response.ok) {
        return {
          ok: false,
          reason: "fetch_failed",
          message: `A SEFAZ respondeu com erro (${response.status}). Tente novamente em instantes.`,
          debug: { status: response.status, host: new URL(current).hostname },
        };
      }

      const declared = Number(response.headers.get("content-length") ?? 0);
      if (declared > MAX_BYTES) {
        return { ok: false, reason: "too_large", message: "A página da nota é grande demais para ser lida." };
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > MAX_BYTES) {
        return { ok: false, reason: "too_large", message: "A página da nota é grande demais para ser lida." };
      }
      return { ok: true, html: decodeBody(bytes, response.headers.get("content-type")), finalUrl: current };
    }

    return { ok: false, reason: "fetch_failed", message: "A SEFAZ redirecionou muitas vezes. Tente novamente." };
  } catch (error) {
    if ((error as { name?: string }).name === "AbortError") {
      return { ok: false, reason: "timeout", message: "A SEFAZ demorou demais para responder. Tente novamente." };
    }
    const { code, hint } = describeNetworkError(error);
    const host = (() => {
      try {
        return new URL(current).hostname;
      } catch {
        return undefined;
      }
    })();
    console.warn("[nfce] falha de rede ao acessar a SEFAZ", { host, code, message: (error as Error)?.message });
    return {
      ok: false,
      reason: "fetch_failed",
      message: `Não foi possível acessar a página da SEFAZ agora: ${hint}. (código: ${code})`,
      debug: { host },
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Alguns portais têm o certificado emitido para o domínio novo, enquanto o QR
 * impresso na nota ainda aponta para o domínio antigo. Quando o certificado não
 * confere com o nome do QR, tentamos o endereço equivalente (a verificação de
 * certificado continua LIGADA nas duas tentativas).
 */
const HOST_ALIASES: Record<string, string[]> = {
  "nfce.set.rn.gov.br": ["nfce.sefaz.rn.gov.br"],
  "www.set.rn.gov.br": ["www.sefaz.rn.gov.br"],
};

export function aliasUrls(rawUrl: string): string[] {
  try {
    const url = new URL(rawUrl);
    return (HOST_ALIASES[url.hostname.toLowerCase()] ?? []).map((host) => {
      const next = new URL(url.toString());
      next.hostname = host;
      next.protocol = "https:";
      next.port = "";
      return next.toString();
    });
  } catch {
    return [];
  }
}

export async function fetchNfceHtml(
  rawUrl: string,
): Promise<{ ok: true; html: string; finalUrl: string } | NfceFetchFailure> {
  const first = await fetchNfceHtmlOnce(rawUrl);
  if (first.ok || first.reason !== "fetch_failed") return first;
  const retriable = /ERR_TLS_CERT_ALTNAME_INVALID|ENOTFOUND|EAI_AGAIN/.test(first.message);
  if (!retriable) return first;
  for (const alt of aliasUrls(rawUrl)) {
    const result = await fetchNfceHtmlOnce(alt);
    if (result.ok) return result;
    console.warn("[nfce] endereço alternativo também falhou", { host: new URL(alt).hostname });
  }
  return first;
}

/** Busca a página e já extrai os itens. */
export async function importNfceFromUrl(rawUrl: string): Promise<NfceImportResult> {
  const page = await fetchNfceHtml(rawUrl);
  if (!page.ok) return page;
  const parsed = parseNfceHtml(page.html);
  if (!parsed.ok) {
    // Só números de diagnóstico: o conteúdo da nota pode ter dados pessoais (CPF).
    console.warn("[nfce] sem itens", { host: new URL(page.finalUrl).hostname, ...parsed.debug });
  }
  return parsed;
}
