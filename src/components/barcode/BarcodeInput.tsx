import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../theme/colors";
import { getBarcodeType, isValidBarcode, normalizeBarcode } from "../../lib/barcode";

type Props = {
  onSubmit: (code: string) => void;
  autoFocus?: boolean;
  initialValue?: string;
};

/**
 * Campo de digitação manual do código de barras — usado como fallback do
 * `BarcodeScanner` (web sem câmera, permissão negada) e também disponível
 * direto no formulário de produto para quem prefere digitar.
 */
export function BarcodeInput({ onSubmit, autoFocus, initialValue = "" }: Props) {
  const [value, setValue] = useState(initialValue);
  const digits = normalizeBarcode(value);
  const showFeedback = digits.length >= 8;
  const valid = isValidBarcode(digits);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Código de barras</Text>
      <View style={[styles.row, showFeedback && !valid && styles.rowInvalid]}>
        <MaterialCommunityIcons name="barcode" size={18} color={colors.muted} />
        <TextInput
          value={value}
          onChangeText={setValue}
          keyboardType="number-pad"
          placeholder="Digite os números do código (EAN-13/EAN-8)"
          placeholderTextColor={colors.muted}
          autoFocus={autoFocus}
          style={styles.input}
          maxLength={14}
          onSubmitEditing={() => valid && onSubmit(digits)}
        />
      </View>
      {showFeedback ? (
        <Text style={[styles.feedback, { color: valid ? colors.green : colors.red }]}>
          {valid ? `${getBarcodeType(digits)} válido` : "Código inválido — confira os dígitos"}
        </Text>
      ) : (
        <Text style={styles.helper}>Aceita EAN-13, EAN-8 e UPC-A. Zeros à esquerda são preservados.</Text>
      )}
      <Pressable disabled={!valid} onPress={() => onSubmit(digits)} style={[styles.button, !valid && styles.buttonDisabled]}>
        <Text style={styles.buttonText}>Usar este código</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: { color: "#C7D7CE", fontSize: 12, fontWeight: "700" },
  row: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 9,
  },
  rowInvalid: { borderColor: colors.red },
  input: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 10, letterSpacing: 1 },
  feedback: { fontSize: 11, fontWeight: "700" },
  helper: { color: colors.muted, fontSize: 11 },
  button: { marginTop: 6, minHeight: 46, borderRadius: 12, backgroundColor: colors.green, alignItems: "center", justifyContent: "center" },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: colors.background, fontWeight: "800", fontSize: 13 },
});
