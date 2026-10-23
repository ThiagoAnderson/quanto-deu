import { useState } from "react";
import { ActionSheetIOS, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as ImagePicker from "expo-image-picker";
import { colors } from "../../theme/colors";
import { ProductImage } from "./ProductImage";
import { Alert } from "../../lib/alert";

type Props = {
  uri?: string | null;
  category?: string | null;
  onChange: (uri: string | null) => void;
};

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  quality: 0.6,
  allowsEditing: true,
  aspect: [1, 1],
};

/**
 * Foto do produto: tirar na hora ou escolher da galeria. Acesso real à
 * câmera/galeria via `expo-image-picker` — devolve só a URI local; quem
 * chama decide quando (e se) enviar para armazenamento remoto
 * (`resolveProductImageUri`, chamado no salvar da tela de produto).
 */
export function ProductImagePicker({ uri, category, onChange }: Props) {
  const [busy, setBusy] = useState(false);

  const pickFromCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permissão necessária", "Precisamos da câmera para tirar a foto do produto.");
      return;
    }
    setBusy(true);
    try {
      const result = await ImagePicker.launchCameraAsync(PICKER_OPTIONS);
      if (!result.canceled && result.assets[0]) onChange(result.assets[0].uri);
    } catch {
      Alert.alert("Câmera indisponível", "Não foi possível abrir a câmera neste dispositivo.");
    } finally {
      setBusy(false);
    }
  };

  const pickFromLibrary = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permissão necessária", "Precisamos de acesso às fotos para escolher a imagem do produto.");
      return;
    }
    setBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
      if (!result.canceled && result.assets[0]) onChange(result.assets[0].uri);
    } finally {
      setBusy(false);
    }
  };

  const openOptions = () => {
    const canUseCamera = Platform.OS !== "web"; // expo-image-picker não abre câmera nativa no navegador
    const options = [
      ...(canUseCamera ? ["Tirar foto"] : []),
      "Escolher da galeria",
      ...(uri ? ["Remover foto"] : []),
      "Cancelar",
    ];
    const cancelIndex = options.length - 1;
    const destructiveIndex = uri ? options.length - 2 : undefined;

    const handle = (index: number) => {
      const label = options[index];
      if (label === "Tirar foto") void pickFromCamera();
      else if (label === "Escolher da galeria") void pickFromLibrary();
      else if (label === "Remover foto") onChange(null);
    };

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: cancelIndex, destructiveButtonIndex: destructiveIndex }, handle);
    } else {
      // Android/web: Alert com botões cobre bem o caso (2 a 3 opções).
      Alert.alert(
        "Foto do produto",
        undefined,
        options.slice(0, -1).map((label, index) => ({ text: label, onPress: () => handle(index), style: label === "Remover foto" ? "destructive" : "default" })),
      );
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Foto</Text>
      <Pressable
        onPress={openOptions}
        disabled={busy}
        style={styles.tile}
        accessibilityRole="button"
        accessibilityLabel={uri ? "Trocar foto do produto" : "Adicionar foto do produto"}
        accessibilityHint="Tirar foto ou escolher da galeria"
      >
        <ProductImage uri={uri} category={category} size={64} />
        <View style={styles.tileText}>
          <Text style={styles.tileTitle}>{uri ? "Trocar foto" : "Adicionar foto"}</Text>
          <Text style={styles.tileSubtitle}>Tirar foto ou escolher da galeria</Text>
        </View>
        <MaterialCommunityIcons name="camera-outline" size={20} color={colors.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: { color: "#C7D7CE", fontSize: 12, fontWeight: "700" },
  tile: {
    minHeight: 64,
    borderRadius: 13,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tileText: { flex: 1 },
  tileTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  tileSubtitle: { color: colors.muted, fontSize: 11, marginTop: 2 },
});
