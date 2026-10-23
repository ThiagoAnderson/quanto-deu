
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import {
  CameraView,
  scanFromURLAsync,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { colors } from "../../theme/colors";
import {
  isValidBarcode,
  normalizeBarcode,
  SCANNABLE_BARCODE_TYPES,
} from "../../lib/barcode";
import { ScanOverlay } from "./ScanOverlay";
import { BarcodeInput } from "./BarcodeInput";
import { QrCodeInput } from "./QrCodeInput";
import { Alert } from "../../lib/alert";

type ScannerState =
  | "checking"
  | "granted"
  | "denied"
  | "blocked"
  | "unavailable";

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Modo padrão: leitura de código de barras de produtos. */
  mode?: "barcode" | "qr";
  /** Retorna o código do produto ou o conteúdo completo do QR. */
  onScanned: (code: string) => void;
};

const RESCAN_COOLDOWN_MS = 2500;

export function BarcodeScanner({
  visible,
  onClose,
  onScanned,
  mode = "barcode",
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [mountError, setMountError] = useState(false);
  const lastCodeRef = useRef<{ code: string; at: number } | null>(null);
  const [manualFallback, setManualFallback] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const scanLockedRef = useRef(false);

  useEffect(() => {
    if (visible) {
      scanLockedRef.current = false;
      setTorchEnabled(false);
      setManualFallback(false);
      setMountError(false);
      lastCodeRef.current = null;
    }
  }, [visible, mode]);

  const state: ScannerState = mountError
    ? "unavailable"
    : !permission
      ? "checking"
      : permission.granted
        ? "granted"
        : permission.canAskAgain
          ? "denied"
          : "blocked";

  const handleScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (scanLockedRef.current) return;

      // No modo QR, preservamos o conteúdo original, inclusive URLs.
      // No modo de produto, mantemos a normalização e validação existentes.
      const code =
        mode === "qr" ? result.data.trim() : normalizeBarcode(result.data);

      if (!code) return;

      const now = Date.now();
      const last = lastCodeRef.current;

      if (
        last &&
        last.code === code &&
        now - last.at < RESCAN_COOLDOWN_MS
      ) {
        return;
      }

      lastCodeRef.current = { code, at: now };

      if (mode === "barcode" && !isValidBarcode(code)) {
        return;
      }

      scanLockedRef.current = true;

      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => undefined);

      onScanned(code);
    },
    [mode, onScanned],
  );

  /** Lê o QR a partir de uma foto/print da galeria (útil com QR amassado ou pequeno). */
  const scanFromGallery = useCallback(async () => {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 1,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) return;

      const found = await scanFromURLAsync(picked.assets[0].uri, ["qr"]);
      const data = found.find((item) => item.data?.trim())?.data;

      if (!data) {
        Alert.alert(
          "QR Code não encontrado",
          "Não foi possível ler um QR Code nessa imagem. Tente uma foto mais nítida e próxima, ou digite a chave da nota.",
        );
        return;
      }
      handleScanned({ ...found[0], data });
    } catch {
      Alert.alert("Erro ao ler a imagem", "Tente outra imagem ou digite a chave da nota.");
    }
  }, [handleScanned]);

  const close = () => {
    setManualFallback(false);
    setTorchEnabled(false);
    scanLockedRef.current = false;
    setMountError(false);
    onClose();
  };

  const scannerTypes =
    mode === "qr" ? ["qr" as const] : [...SCANNABLE_BARCODE_TYPES];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={close}
    >
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Text style={styles.title}>
            {mode === "qr" ? "Ler QR da nota fiscal" : "Escanear código"}
          </Text>

          <Pressable
            onPress={close}
            hitSlop={10}
            accessibilityLabel="Fechar"
          >
            <MaterialCommunityIcons
              name="close"
              size={24}
              color={colors.text}
            />
          </Pressable>
        </View>

        {manualFallback || state === "unavailable" ? (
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

            {state !== "unavailable" && Platform.OS !== "web" ? (
              <Pressable
                onPress={() => setManualFallback(false)}
                style={styles.linkButton}
              >
                <Text style={styles.linkText}>Tentar câmera de novo</Text>
              </Pressable>
            ) : null}

            {state === "unavailable" ? (
              <Text style={styles.helper}>
                A câmera não está disponível neste dispositivo/navegador.
                Digite o código manualmente.
              </Text>
            ) : null}
          </View>
        ) : state === "checking" ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.green} />
          </View>
        ) : state === "granted" ? (
          <View style={StyleSheet.absoluteFillObject}>
            <CameraView
          style={StyleSheet.absoluteFillObject}
              facing="back"
              barcodeScannerSettings={{
              barcodeTypes: scannerTypes,
            }}
              enableTorch={torchEnabled}
              onBarcodeScanned={handleScanned}
              onMountError={() => setMountError(true)}
            />

            <ScanOverlay
              hint={
                mode === "qr"
                  ? "Centralize o QR Code da nota. Se não ler, afaste um pouco o celular, ligue a lanterna ou use a galeria"
                  : "Centralize o código dentro da moldura"
              }
            />

            <View style={styles.cameraActions}>
              <Pressable
                onPress={() => setTorchEnabled((value) => !value)}
                style={[
                  styles.cameraActionButton,
                  torchEnabled ? styles.cameraActionActive : null,
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  torchEnabled ? "Desligar lanterna" : "Ligar lanterna"
                }
              >
                <MaterialCommunityIcons
                  name={torchEnabled ? "flashlight" : "flashlight-off"}
                  size={18}
                  color={colors.text}
                />
                <Text style={styles.cameraActionText}>
                  {torchEnabled ? "Lanterna ligada" : "Lanterna"}
                </Text>
              </Pressable>

              {mode === "qr" && Platform.OS !== "web" ? (
                <Pressable
                  onPress={scanFromGallery}
                  style={styles.cameraActionButton}
                  accessibilityRole="button"
                  accessibilityLabel="Ler QR de uma imagem da galeria"
                >
                  <MaterialCommunityIcons
                    name="image-outline"
                    size={16}
                    color={colors.text}
                  />
                  <Text style={styles.cameraActionText}>Galeria</Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => setManualFallback(true)}
                style={styles.cameraActionButton}
              >
                <MaterialCommunityIcons
                  name="keyboard-outline"
                  size={16}
                  color={colors.text}
                />
                <Text style={styles.cameraActionText}>
                  {mode === "qr" ? "Digitar chave" : "Digitar código"}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.center}>
            <MaterialCommunityIcons
              name="camera-off-outline"
              size={34}
              color={colors.muted}
            />

            <Text style={styles.permissionTitle}>
              {state === "blocked"
                ? "Permissão de câmera bloqueada"
                : "Precisamos da câmera para escanear"}
            </Text>

            <Text style={styles.helper}>
              {state === "blocked"
                ? "Você negou o acesso à câmera anteriormente. Habilite nas configurações do sistema para escanear, ou digite o código."
                : "Vamos pedir sua permissão para abrir a câmera e ler o código."}
            </Text>

            {state === "denied" ? (
              <Pressable
                onPress={requestPermission}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>
                  Permitir câmera
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => setManualFallback(true)}
              style={styles.linkButton}
            >
              <Text style={styles.linkText}>
                Digitar código manualmente
              </Text>
            </Pressable>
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
  },
  title: { color: colors.text, fontSize: 16, fontWeight: "800" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 34,
    gap: 8,
  },
  permissionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
    marginTop: 6,
  },
  helper: {
    color: colors.muted,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
  },
  primaryButton: {
    marginTop: 14,
    backgroundColor: colors.green,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 22,
  },
  primaryButtonText: {
    color: colors.background,
    fontWeight: "800",
    fontSize: 13,
  },
  linkButton: { marginTop: 16, paddingVertical: 8 },
  linkText: {
    color: colors.green,
    fontSize: 12,
    fontWeight: "700",
  },
  fallbackWrap: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 8,
  },
  cameraActions: {
    position: "absolute",
    bottom: 32,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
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
  cameraActionActive: {
    backgroundColor: colors.greenDark,
    borderColor: colors.green,
  },
  cameraActionText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "700",
  },
});
