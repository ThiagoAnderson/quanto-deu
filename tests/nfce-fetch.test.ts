import { afterEach, describe, expect, it } from "vitest";
import { describeNetworkError, fetchNfceHtml, importNfceFromUrl } from "../server/nfceFetch";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const NOTE_HTML = `<html><body>
  <div>RAZ&Atilde;O SOCIAL: Mercado Teste Ltda</div><div>CNPJ: 08.030.363/0005-05</div>
  <table><tr><th>Item Descri&ccedil;&atilde;o</th><th>Qtde.</th><th>Unid.</th><th>Vl. unid.</th><th>Desconto</th><th>Vl. total</th></tr>
  <tr><td>001</td><td>LEITE UHT 1L</td><td>2,0</td><td>UN</td><td>4,50</td><td>0,00</td><td>9,00</td></tr></table>
  <table><tr><td>Valor Total dos Produtos (R$)</td><td>9,00</td></tr></table></body></html>`;

type Call = { url: string; cookie?: string };

function stubFetch(responses: Array<Response | Error>) {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url: String(url), cookie: init?.headers?.Cookie });
    const next = responses.shift();
    if (!next) throw new Error("fetch inesperado");
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof fetch;
  return calls;
}

const ok = (body: string | Uint8Array, headers: Record<string, string> = {}) =>
  new Response(body as BodyInit, { status: 200, headers: { "content-type": "text/html; charset=utf-8", ...headers } });

describe("fetchNfceHtml", () => {
  it("nem chama a rede para destinos não permitidos", async () => {
    const calls = stubFetch([]);
    for (const bad of ["https://google.com", "http://169.254.169.254/", "http://localhost:3000", "https://x.sefaz.rn.gov.br.evil.com/"]) {
      const result = await fetchNfceHtml(bad);
      expect(result).toMatchObject({ ok: false, reason: "not_allowed" });
    }
    expect(calls).toHaveLength(0);
  });

  it("segue redirecionamento permitido e repassa o cookie de sessão", async () => {
    const redirect = new Response(null, {
      status: 302,
      headers: { location: "/portal/nota?id=1", "set-cookie": "ASP.NET_SessionId=abc123; path=/; HttpOnly" },
    });
    const calls = stubFetch([redirect, ok(NOTE_HTML)]);
    const result = await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p?x=1");
    expect(result).toMatchObject({ ok: true, finalUrl: "https://nfce.sefaz.rn.gov.br/portal/nota?id=1" });
    expect(calls[0].cookie).toBeUndefined();
    expect(calls[1].cookie).toBe("ASP.NET_SessionId=abc123");
  });

  it("bloqueia redirecionamento para fora das SEFAZ (anti-SSRF)", async () => {
    const calls = stubFetch([new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data" } })]);
    const result = await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p?x=1");
    expect(result).toMatchObject({ ok: false, reason: "not_allowed" });
    expect(calls).toHaveLength(1);
  });

  it("limita a quantidade de redirecionamentos", async () => {
    stubFetch(Array.from({ length: 8 }, () => new Response(null, { status: 302, headers: { location: "/loop" } })));
    expect(await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p")).toMatchObject({ ok: false, reason: "fetch_failed" });
  });

  it("decodifica ISO-8859-1 declarado no cabeçalho", async () => {
    const latin1 = Uint8Array.from([..."Descrição ÃO"].map((ch) => ch.charCodeAt(0)));
    stubFetch([ok(latin1, { "content-type": "text/html; charset=iso-8859-1" })]);
    const result = await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p");
    expect(result.ok && result.html).toBe("Descrição ÃO");
  });

  it("trata erro HTTP, rede e tempo esgotado sem estourar", async () => {
    stubFetch([new Response("erro", { status: 500 })]);
    expect(await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p")).toMatchObject({ ok: false, reason: "fetch_failed", debug: { status: 500 } });

    stubFetch([new Error("ECONNRESET")]);
    expect(await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p")).toMatchObject({ ok: false, reason: "fetch_failed" });

    const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
    stubFetch([abort]);
    expect(await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p")).toMatchObject({ ok: false, reason: "timeout" });
  });

  it("recusa resposta declarada como grande demais", async () => {
    stubFetch([ok("x", { "content-length": String(5 * 1024 * 1024) })]);
    expect(await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p")).toMatchObject({ ok: false, reason: "too_large" });
  });
});

describe("importNfceFromUrl", () => {
  it("busca e extrai os itens de ponta a ponta", async () => {
    stubFetch([ok(NOTE_HTML)]);
    const result = await importNfceFromUrl("https://nfce.sefaz.rn.gov.br/p?x=1");
    expect(result.ok).toBe(true);
    if (result.ok && "note" in result) {
      expect(result.note.items).toHaveLength(1);
      expect(result.note.items[0]).toMatchObject({ description: "LEITE UHT 1L", quantity: 2, unitPrice: 4.5, total: 9 });
      expect(result.note.totalsMatch).toBe(true);
    }
  });

  it("página sem itens devolve no_items (e não dados inventados)", async () => {
    stubFetch([ok("<html><body>Informe o captcha</body></html>")]);
    expect(await importNfceFromUrl("https://nfce.sefaz.rn.gov.br/p")).toMatchObject({ ok: false, reason: "no_items" });
  });
});

describe("falhas de rede", () => {
  const withCause = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: { code, message: code } });

  it("describeNetworkError lê o código escondido em error.cause", () => {
    expect(describeNetworkError(withCause("UNABLE_TO_VERIFY_LEAF_SIGNATURE"))).toMatchObject({ code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE" });
    expect(describeNetworkError(withCause("UNABLE_TO_VERIFY_LEAF_SIGNATURE")).hint).toContain("certificado");
    expect(describeNetworkError(withCause("ECONNRESET")).hint).toContain("não aceitou a conexão");
    expect(describeNetworkError(withCause("ENOTFOUND")).hint).toContain("DNS");
    expect(describeNetworkError(new Error("x"))).toMatchObject({ code: "DESCONHECIDO" });
  });

  it("para certificado com nome errado, informa o nome pedido e os nomes do certificado", () => {
    const error = Object.assign(new TypeError("fetch failed"), {
      cause: {
        code: "ERR_TLS_CERT_ALTNAME_INVALID",
        host: "nfce.set.rn.gov.br",
        cert: { subjectaltname: "DNS:www.set.rn.gov.br, DNS:set.rn.gov.br" },
      },
    });
    const { code, hint } = describeNetworkError(error);
    expect(code).toBe("ERR_TLS_CERT_ALTNAME_INVALID");
    expect(hint).toContain("nfce.set.rn.gov.br");
    expect(hint).toContain("www.set.rn.gov.br, set.rn.gov.br");
  });

  it("não quebra se o erro de certificado vier sem detalhes", () => {
    const error = Object.assign(new TypeError("fetch failed"), { cause: { code: "ERR_TLS_CERT_ALTNAME_INVALID" } });
    expect(describeNetworkError(error).hint).toContain("nome não informado");
  });

  it("a mensagem para o usuário traz o motivo e o código, sem expor a URL", async () => {
    stubFetch([withCause("ECONNRESET")]);
    const result = await fetchNfceHtml("https://nfce.sefaz.rn.gov.br/p?chave=SEGREDO123");
    expect(result).toMatchObject({ ok: false, reason: "fetch_failed" });
    if (!result.ok) {
      expect(result.message).toContain("ECONNRESET");
      expect(result.message).not.toContain("SEGREDO123");
    }
  });
});

describe("endereço alternativo do RN", () => {
  it("se o certificado não confere com nfce.set.rn.gov.br, tenta nfce.sefaz.rn.gov.br", async () => {
    const certError = Object.assign(new TypeError("fetch failed"), {
      cause: { code: "ERR_TLS_CERT_ALTNAME_INVALID", host: "nfce.set.rn.gov.br", cert: { subjectaltname: "DNS:*.sefaz.rn.gov.br" } },
    });
    const calls = stubFetch([certError, new Response(NOTE_HTML, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } })]);
    const result = await fetchNfceHtml("http://nfce.set.rn.gov.br/consultarNFCe.aspx?p=abc|2|1|1|HASH");
    expect(result.ok).toBe(true);
    expect(calls[0].url).toContain("nfce.set.rn.gov.br");
    expect(calls[1].url).toBe("https://nfce.sefaz.rn.gov.br/consultarNFCe.aspx?p=abc|2|1|1|HASH");
  });

  it("não tenta alternativa para hosts sem alias", async () => {
    const certError = Object.assign(new TypeError("fetch failed"), { cause: { code: "ERR_TLS_CERT_ALTNAME_INVALID" } });
    const calls = stubFetch([certError]);
    const result = await fetchNfceHtml("https://nfce.sefaz.ce.gov.br/p?x=1");
    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(1);
  });
});
