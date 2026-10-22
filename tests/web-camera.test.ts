import { describe, expect, it } from "vitest";
import { isPoorLens, rankBackCameras } from "../src/lib/webCamera";

const cam = (label: string, deviceId = label) => ({ deviceId, label });

describe("rankBackCameras", () => {
  it("descarta câmeras frontais", () => {
    const result = rankBackCameras([
      cam("camera2 1, facing front"),
      cam("camera2 0, facing back"),
      cam("Front Camera"),
    ]);
    expect(result.map((c) => c.label)).toEqual(["camera2 0, facing back"]);
  });

  it("deixa ultra-wide, macro e profundidade por último", () => {
    const result = rankBackCameras([
      cam("Back Ultra Wide Camera"),
      cam("Back Camera"),
      cam("Back Macro Camera"),
      cam("Back Telephoto Camera"),
    ]);
    expect(result[0].label).toBe("Back Camera");
    expect(result.slice(1).every((c) => isPoorLens(c.label))).toBe(true);
  });

  it("mantém a ordem original entre câmeras equivalentes", () => {
    const result = rankBackCameras([cam("camera2 0, facing back"), cam("camera2 2, facing back")]);
    expect(result.map((c) => c.label)).toEqual(["camera2 0, facing back", "camera2 2, facing back"]);
  });

  it("devolve lista vazia sem câmeras", () => {
    expect(rankBackCameras([])).toEqual([]);
  });
});

describe("isPoorLens", () => {
  it("reconhece lentes inadequadas para código de barras", () => {
    expect(isPoorLens("Back Ultra Wide Camera")).toBe(true);
    expect(isPoorLens("camera2 3, facing back, macro")).toBe(true);
    expect(isPoorLens("Back Camera")).toBe(false);
    expect(isPoorLens(undefined)).toBe(false);
  });
});
