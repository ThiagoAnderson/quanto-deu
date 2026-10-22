/**
 * Câmera e leitura de códigos no navegador (somente web).
 *
 * Por que isto existe: o `expo-camera` na web abre o vídeo sem pedir
 * resolução (o navegador entrega ~640x480, borrado para códigos de barras),
 * não escolhe a lente traseira certa em celulares com várias câmeras e só
 * decodifica QR Code (via jsQR baixado de um CDN) — EAN-13/8 e UPC nunca
 * são lidos. Aqui usamos `getUserMedia` direto, com resolução alta, foco
 * contínuo, escolha de lente e decodificação por `BarcodeDetector` nativo
 * (Chrome/Android) com ZXing como alternativa (Safari/iOS e outros).
 */
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HTMLCanvasElementLuminanceSource,
  HybridBinarizer,
  MultiFormatReader,
} from "@zxing/library";

export type ScanMode = "barcode" | "qr";

export type CameraInfo = { deviceId: string; label: string };

const FRONT_LABEL = /front|user|frontal|selfie|facetime/i;
// Lentes que não servem para ler código de barras de perto (foco fixo / distante).
const POOR_LENS_LABEL = /ultra|macro|depth|tele|0[.,]5/i;

/**
 * Ordena as câmeras traseiras da melhor para a pior para ler código de
 * barras: descarta frontais e deixa ultra-wide/macro/profundidade por último.
 * Função pura (testável sem navegador).
 */
export function rankBackCameras(devices: CameraInfo[]): CameraInfo[] {
  const back = devices.filter((device) => !FRONT_LABEL.test(device.label));
  const good = back.filter((device) => !POOR_LENS_LABEL.test(device.label));
  const poor = back.filter((device) => POOR_LENS_LABEL.test(device.label));
  return [...good, ...poor];
}

export function isPoorLens(label: string | undefined): boolean {
  return Boolean(label && POOR_LENS_LABEL.test(label));
}

export function isCameraSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    (typeof window === "undefined" || window.isSecureContext !== false)
  );
}

export type CameraSession = {
  stream: MediaStream;
  track: MediaStreamTrack;
  deviceId: string | undefined;
  label: string;
  /** Câmeras traseiras disponíveis, da melhor para a pior. */
  backCameras: CameraInfo[];
  capabilities: {
    torch: boolean;
    zoom: { min: number; max: number } | null;
    focusContinuous: boolean;
    focusSingleShot: boolean;
  };
};

async function openStream(deviceId?: string): Promise<MediaStream> {
  const quality = {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 30 },
  };
  const video: MediaTrackConstraints = deviceId
    ? { deviceId: { exact: deviceId }, ...quality }
    : { facingMode: { ideal: "environment" }, ...quality };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video });
  } catch (error) {
    // Dispositivo antigo que não aceita as restrições: tenta o mínimo.
    if ((error as DOMException)?.name === "OverconstrainedError") {
      return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    }
    throw error;
  }
}

async function listBackCameras(): Promise<CameraInfo[]> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return rankBackCameras(
      devices
        .filter((device) => device.kind === "videoinput")
        .map((device) => ({ deviceId: device.deviceId, label: device.label })),
    );
  } catch {
    return [];
  }
}

function readCapabilities(track: MediaStreamTrack): CameraSession["capabilities"] {
  const caps = (track.getCapabilities?.() ?? {}) as Record<string, any>;
  const focusModes: string[] = Array.isArray(caps.focusMode) ? caps.focusMode : [];
  return {
    torch: Boolean(caps.torch),
    zoom:
      caps.zoom && typeof caps.zoom.max === "number"
        ? { min: caps.zoom.min ?? 1, max: caps.zoom.max }
        : null,
    focusContinuous: focusModes.includes("continuous"),
    focusSingleShot: focusModes.includes("single-shot"),
  };
}

async function applyAdvanced(track: MediaStreamTrack, constraint: Record<string, unknown>) {
  try {
    await track.applyConstraints({ advanced: [constraint] } as MediaTrackConstraints);
    return true;
  } catch {
    return false;
  }
}

/**
 * Abre a câmera traseira em alta resolução, troca lentes ruins (ultra-wide,
 * macro) por uma melhor quando existir e liga o foco contínuo.
 */
export async function startCamera(deviceId?: string): Promise<CameraSession> {
  let stream = await openStream(deviceId);
  let track = stream.getVideoTracks()[0];
  // Os rótulos das câmeras só aparecem depois que a permissão é concedida.
  const backCameras = await listBackCameras();

  if (!deviceId && isPoorLens(track.label)) {
    const better = backCameras.find((camera) => !isPoorLens(camera.label));
    if (better && better.deviceId !== track.getSettings().deviceId) {
      try {
        const next = await openStream(better.deviceId);
        stream.getTracks().forEach((t) => t.stop());
        stream = next;
        track = stream.getVideoTracks()[0];
      } catch {
        /* mantém a lente atual */
      }
    }
  }

  const capabilities = readCapabilities(track);
  if (capabilities.focusContinuous) {
    await applyAdvanced(track, { focusMode: "continuous" });
  }

  return {
    stream,
    track,
    deviceId: track.getSettings().deviceId,
    label: track.label,
    backCameras,
    capabilities,
  };
}

export function stopCamera(session: CameraSession | null) {
  session?.stream.getTracks().forEach((track) => track.stop());
}

export function setTorch(session: CameraSession, on: boolean) {
  return applyAdvanced(session.track, { torch: on });
}

export function setZoom(session: CameraSession, level: number) {
  const range = session.capabilities.zoom;
  if (!range) return Promise.resolve(false);
  const clamped = Math.min(range.max, Math.max(range.min, level));
  return applyAdvanced(session.track, { zoom: clamped });
}

/** Toque na tela: pede um novo foco (quando o aparelho permite) e volta ao contínuo. */
export async function refocus(session: CameraSession) {
  const { focusSingleShot, focusContinuous } = session.capabilities;
  if (!focusSingleShot) return;
  await applyAdvanced(session.track, { focusMode: "single-shot" });
  if (focusContinuous) {
    setTimeout(() => {
      void applyAdvanced(session.track, { focusMode: "continuous" });
    }, 1200);
  }
}

// ---------------------------------------------------------------------------
// Decodificação
// ---------------------------------------------------------------------------

export type Decoder = (video: HTMLVideoElement) => Promise<string | null>;

const NATIVE_FORMATS: Record<ScanMode, string[]> = {
  barcode: ["ean_13", "ean_8", "upc_a", "upc_e"],
  qr: ["qr_code"],
};

async function createNativeDecoder(mode: ScanMode): Promise<Decoder | null> {
  const Detector = (globalThis as any).BarcodeDetector;
  if (!Detector) return null;
  try {
    const supported: string[] = (await Detector.getSupportedFormats?.()) ?? [];
    const formats = NATIVE_FORMATS[mode].filter((format) => supported.includes(format));
    if (formats.length === 0) return null;
    const detector = new Detector({ formats });
    return async (video) => {
      const results = await detector.detect(video);
      return results?.[0]?.rawValue ?? null;
    };
  } catch {
    return null;
  }
}

function createZxingDecoder(mode: ScanMode): Decoder {
  const reader = new MultiFormatReader();
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(
    DecodeHintType.POSSIBLE_FORMATS,
    mode === "qr"
      ? [BarcodeFormat.QR_CODE]
      : [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E],
  );
  hints.set(DecodeHintType.TRY_HARDER, true);
  reader.setHints(hints);

  const canvas = document.createElement("canvas");
  const MAX_WIDTH = 1280;

  return async (video) => {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return null;
    const scale = Math.min(1, MAX_WIDTH / width);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    try {
      const source = new HTMLCanvasElementLuminanceSource(canvas);
      const bitmap = new BinaryBitmap(new HybridBinarizer(source));
      return reader.decode(bitmap).getText();
    } catch {
      // NotFoundException e similares: nenhum código neste quadro.
      return null;
    }
  };
}

export async function createDecoder(mode: ScanMode): Promise<Decoder> {
  return (await createNativeDecoder(mode)) ?? createZxingDecoder(mode);
}
