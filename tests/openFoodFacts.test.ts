import { describe, expect, it } from "vitest";
import { lookupOpenFoodFacts, mapOffCategory, mapOffProduct } from "../src/lib/openFoodFacts";

const jsonResponse = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

describe("mapOffCategory", () => {
  it("bebidas pela tag completa", () => {
    expect(mapOffCategory(["en:beverages", "en:sodas"])).toBe("Bebidas");
  });
  it("carne NÃO vira bebida (steak/swine não casam com tea/wine)", () => {
    expect(mapOffCategory(["en:meats", "en:beef-steaks", "en:swine-meats"])).toBe("Alimentos");
  });
  it("arroz (raiz 'foods-and-beverages') continua alimento", () => {
    expect(mapOffCategory(["en:plant-based-foods-and-beverages", "en:cereals-and-potatoes", "en:rices"])).toBe("Alimentos");
  });
  it("limpeza e higiene por palavra inteira", () => {
    expect(mapOffCategory(["en:household-cleaning-products"])).toBe("Limpeza");
    expect(mapOffCategory(["en:shampoos"])).toBe("Higiene");
  });
  it("sem tags: undefined (a tela usa 'Outros')", () => {
    expect(mapOffCategory(undefined)).toBeUndefined();
    expect(mapOffCategory([])).toBeUndefined();
  });
});

describe("mapOffProduct", () => {
  it("monta nome + embalagem e separa a marca", () => {
    const data = mapOffProduct({ product_name: "Arroz Branco", brands: "Tio João, Outra", quantity: "5 kg", categories_tags: ["en:rices"] }, "7896006711117");
    expect(data).toEqual({ name: "Arroz Branco 5 kg", barcode: "7896006711117", brand: "Tio João", packageSize: "5 kg", category: "Alimentos" });
  });
  it("não repete a embalagem se já está no nome", () => {
    expect(mapOffProduct({ product_name: "Arroz 5kg", quantity: "5 kg" }, "1")?.name).toBe("Arroz 5kg");
  });
  it("prefere o nome em português", () => {
    expect(mapOffProduct({ product_name: "Rice", product_name_pt: "Arroz" }, "1")?.name).toBe("Arroz");
  });
  it("sem nome utilizável: null", () => {
    expect(mapOffProduct({ product_name: "   " }, "1")).toBeNull();
    expect(mapOffProduct(undefined, "1")).toBeNull();
  });
});

describe("lookupOpenFoodFacts", () => {
  it("encontrado", async () => {
    const fetchMock = (async () => jsonResponse({ status: 1, product: { product_name: "Leite", quantity: "1 L" } })) as unknown as typeof fetch;
    const result = await lookupOpenFoodFacts("7891000100103", fetchMock);
    expect(result.found).toBe(true);
    if (result.found) expect(result.data.name).toBe("Leite 1 L");
  });
  it("não encontrado (status 0 e HTTP 404)", async () => {
    const a = (async () => jsonResponse({ status: 0 })) as unknown as typeof fetch;
    const b = (async () => jsonResponse({ status: 0 }, 404)) as unknown as typeof fetch;
    expect(await lookupOpenFoodFacts("7891000100103", a)).toEqual({ found: false, reason: "not_found" });
    expect(await lookupOpenFoodFacts("7891000100103", b)).toEqual({ found: false, reason: "not_found" });
  });
  it("falha de rede/HTTP 500 nunca lança: vira reason network", async () => {
    const boom = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const server = (async () => jsonResponse({}, 500)) as unknown as typeof fetch;
    expect(await lookupOpenFoodFacts("7891000100103", boom)).toEqual({ found: false, reason: "network" });
    expect(await lookupOpenFoodFacts("7891000100103", server)).toEqual({ found: false, reason: "network" });
  });
  it("código vazio: invalid, sem chamar a rede", async () => {
    let called = false;
    const spy = (async () => {
      called = true;
      return jsonResponse({});
    }) as unknown as typeof fetch;
    expect(await lookupOpenFoodFacts("abc", spy)).toEqual({ found: false, reason: "invalid" });
    expect(called).toBe(false);
  });
});
