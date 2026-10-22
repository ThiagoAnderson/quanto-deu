import { createElement, useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../theme/colors";
import { isValidBarcode, normalizeBarcode } from "../../lib/barcode";
import {
  createDecoder,
  isCameraSupported,
  refocus,
  setTorch,
  setZoom,
  startCamera,
  stopCamera,
  type CameraSession,
} from "../../lib/webCamera";
import { ScanOverlay } from "./ScanOverlay";
import { BarcodeInput } from "./BarcodeInput";
import { QrCodeInput } from "./QrCodeInput";

/**
 * Scanner para a WEB. Substitui `BarcodeScanner.tsx` (expo-camera) no
 * navegador — o Metro escolhe este arquivo automaticamente por causa do
 * sufixo `.web.tsx`. Veja `src/lib/webCamera.ts` para o motivo.
 */

type Status = "starting" | "running" | "denied" | "unavailable";

type Props = {
  visible: boolean;
  onClose: () => void;
  mode?: "barcode" | "qr";
  onScanned: (code: string) => void;
};

const RESCAN_COOLDOWN_MS = 2500;
const SCAN_INTERVAL_MS = 140;

export function BarcodeScanner({ visible, onClose, onScanned, mode = "barcode" }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<CameraSession | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number } | null>(null);
  const scanLockedRef = useRef(false);
  const onScannedRef = useRef(onScanned);
  onScannedRef.current = onScanned;

  const [status, setStatus] = useState<Status>("starting");
  const [manualFallback, setManualFallback] = useState(false);
  const [deviceId, setDeviceId] = useState<string | undefined>(undefined);
  const [retryKey, setRetryKey] = useState(0);
  const [cameraCount, setCameraCount] = useState(0);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [maxZoom, setMaxZoom] = useState<number | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);

  const handleRaw = useCallback(
    (raw: string) => {
      if (scanLockedRef.current) return;
      const code = mode === "qr" ? raw.trim() : normalizeBarcode(raw);
      if (!code) return;

      const now = Date.now();
      const last = lastCodeRef.current;
      if (last && last.code === code && now - last.at < RESCAN_COOLDOWN_MS) return;
      lastCodeRef.current = { code, at: now };

      if (mode === "barcode" && !isValidBarcode(code)) return;

      scanLockedRef.current = true;
      try {
        navigator.vibrate?.(60);
      } catch {
        /* sem vibração neste navegador */
      }
      onScannedRef.current(code);
    },
    [mode],
  );

  useEffect(() => {
    if (visible) {
      scanLockedRef.current = false;
      lastCodeRef.current = null;
      setManualFallback(false);
      setTorchOn(false);
      setZoomLevel(1);
      setDeviceId(undefined);
    }
  }, [visible, mode]);

  useEffect(() => {
    if (!visible || manualFallback) return;

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let session: CameraSession | null = null;
    setStatus("starting");

    void (async () => {
      if (!isCameraSupported()) {
        setStatus("unavailable");
        return;
      }
      try {
        session = await startCamera(deviceId);
        if (cancelled) {
          stopCamera(session);
          return;
        }
        sessionRef.current = session;
        setCameraCount(session.backCameras.length);
        setHasTorch(session.capabilities.torch);
        setMaxZoom(session.capabilities.zoom ? session.capabilities.zoom.max : null);

        const video = videoRef.current;
        if (!video) {
          stopCamera(session);
          return;
        }
        video.srcObject = session.stream;
        await video.play().catch(() => undefined);
        if (cancelled) return;
        setStatus("running");

        const decode = await createDecoder(mode);
        let busy = false;
        timer = setInterval(async () => {
          if (busy || scanLockedRef.current || !videoRef.current) return;
          busy = true;
          try {
            const raw = await decode(videoRef.current);
            if (raw) handleRaw(raw);
          } catch {
            /* quadro sem código */
          } finally {
            busy = false;
          }
        }, SCAN_INTERVAL_MS);
      } catch (error) {
        if (cancelled) return;
        const name = (error as DOMException)?.name;
        setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
      }
    })();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      stopCamera(session);
      sessionRef.current = null;
    };
  }, [visible, manualFallback, deviceId, retryKey, mode, handleRaw]);

  const close = () => {
    scanLockedRef.current = false;
    setManualFallback(false);
    onClose();
  };

  const switchCamera = () => {
    const session = sessionRef.current;
    if (!session || session.backCameras.length < 2) return;
    const index = session.backCameras.findIndex((camera) => camera.deviceId === session.deviceId);
    const next = session.backCameras[(index + 1) % session.backCameras.length];
    setTorchOn(false);
    setZoomLevel(1);
    setDeviceId(next.deviceId);
  };

  const toggleTorch = () => {
    const session = sessionRef.current;
    if (!session) return;
    const next = !torchOn;
    void setTorch(session, next).then((ok) => ok && setTorchOn(next));
  };

  const changeZoom = (level: number) => {
    const session = sessionRef.current;
    if (!session) return;
    void setZoom(session, level).then((ok) => ok && setZoomLevel(level));
  };

  const zoomOptions = maxZoom && maxZoom >= 1.5 ? [1, Math.min(2, maxZoom)] : [];
  const showFallback = manualFallback || status === "unavailable";

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Text style={styles.title}>
            {mode === "qr" ? "Ler QR da nota fiscal" : "Escanear código"}
          </Text>
          <Pressable onPress={close} hitSlop={10} accessibilityLabel="Fechar">
            <MaterialCommunityIcons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>

        {showFallback ? (
          <View style={styles.fallbackWrap}>
            {mode === "qr" ? (
              <QrCodeInput
                autoFocus
                onSubmit={(content) => {
                  scanLockedRef.current = true;
                  onScanned(content);
                }}
              />
            ) : (
              <BarcodeInput
                autoFocus
                onSubmit={(code) => {
                  scanLockedRef.current = true;
                  onScanned(code);
                }}
              />
            )}
            {status === "unavailable" ? (
              <Text style={styles.helper}>
                A câmera não está disponível neste navegador (ela só funciona em
                endereços https). Digite o código manualmente.
              </Text>
            ) : (
              <Pressable onPress={() => setManualFallback(false)} style={styles.linkButton}>
                <Text style={styles.linkText}>Tentar câmera de novo</Text>
              </Pressable>
            )}
          </View>
        ) : status === "denied" ? (
          <View style={styles.center}>
            <MaterialCommunityIcons name="camera-off-outline" size={34} color={colors.muted} />
            <Text style={styles.permissionTitle}>Permissão de câmera bloqueada</Text>
            <Text style={styles.helper}>
              Toque no cadeado (ou nos três pontinhos) ao lado do endereço do site,
              permita o uso da câmera e tente de novo.
            </Text>
            <Pressable onPress={() => setRetryKey((value) => value + 1)} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Tentar de novo</Text>
            </Pressable>
            <Pressable onPress={() => setManualFallback(true)} style={styles.linkButton}>
              <Text style={styles.linkText}>Digitar código manualmente</Text>
            </Pressable>
          </View>
        ) : (
          <View style={StyleSheet.absoluteFillObject}>
            {createElement("video", {
              ref: videoRef,
              autoPlay: true,
              playsInline: true,
              muted: true,
              onClick: () => {
                if (sessionRef.current) void refocus(sessionRef.current);
              },
              style: {
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                backgroundColor: "#000",
              },
            })}

            {status === "starting" ? (
              <View style={[styles.center, StyleSheet.absoluteFillObject]} pointerEvents="none">
                <ActivityIndicator color={colors.green} />
              </View>
            ) : (
              <>
                <ScanOverlay
                  hint={
                    mode === "qr"
                      ? "Centralize o QR Code da nota. Se não ler, afaste um pouco o celular e toque na tela para focar"
                      : "Centralize o código. Toque na tela para focar"
                  }
                />
                <View style={styles.cameraActions}>
                  {hasTorch ? (
                    <Pressable
                      onPress={toggleTorch}
                      style={[styles.cameraActionButton, torchOn ? styles.cameraActionActive : null]}
                      accessibilityLabel={torchOn ? "Desligar lanterna" : "Ligar lanterna"}
                    >
                      <MaterialCommunityIcons
                        name={torchOn ? "flashlight" : "flashlight-off"}
                        size={18}
                        color={colors.text}
                      />
                    </Pressable>
                  ) : null}

                  {zoomOptions.map((level) => (
                    <Pressable
                      key={level}
                      onPress={() => changeZoom(level)}
                      style={[styles.cameraActionButton, zoomLevel === level ? styles.cameraActionActive : null]}
                      accessibilityLabel={`Zoom ${level}x`}
                    >
                      <Text style={styles.cameraActionText}>{level}x</Text>
                    </Pressable>
                  ))}

                  {cameraCount > 1 ? (
                    <Pressable
                      onPress={switchCamera}
                      style={styles.cameraActionButton}
                      accessibilityLabel="Trocar câmera"
                    >
                      <MaterialCommunityIcons name="camera-flip-outline" size={18} color={colors.text} />
                    </Pressable>
                  ) : null}

                  <Pressable onPress={() => setManualFallback(true)} style={styles.cameraActionButton}>
                    <MaterialCommunityIcons name="keyboard-outline" size={16} color={colors.text} />
                    <Text style={styles.cameraActionText}>{mode === "qr" ? "Digitar chave" : "Digitar"}</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 54,
    paddingBottom: 14,
    zIndex: 2,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: "800" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 34, gap: 8 },
  permissionTitle: { color: colors.text, fontSize: 15, fontWeight: "800", textAlign: "center", marginTop: 6 },
  helper: { color: colors.muted, fontSize: 12, textAlign: "center", lineHeight: 18 },
  primaryButton: { marginTop: 14, backgroundColor: colors.green, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 22 },
  primaryButtonText: { color: colors.background, fontWeight: "800", fontSize: 13 },
  linkButton: { marginTop: 16, paddingVertical: 8 },
  linkText: { color: colors.green, fontSize: 12, fontWeight: "700" },
  fallbackWrap: { flex: 1, paddingHorizontal: 20, paddingTop: 20, gap: 8 },
  cameraActions: {
    position: "absolute",
    bottom: 32,
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  cameraActionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(16,43,34,0.92)",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  cameraActionActive: { backgroundColor: colors.greenDark, borderColor: colors.green },
  cameraActionText: { color: colors.text, fontSize: 11, fontWeight: "700" },
});
