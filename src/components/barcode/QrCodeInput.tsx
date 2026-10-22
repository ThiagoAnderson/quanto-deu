import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../theme/colors";
import { parseNfceQr } from "../../lib/nfce";

type Props = {
  onSubmit: (content: string) => void;
  autoFocus?: boolean;
};

/**
 * Entrada manual para o modo QR: aceita a URL do QR Code da nota ou a chave
 * de acesso impressa (44 caracteres, com ou sem espaços). Substitui o
 * BarcodeInput nesse modo, que só aceitava até 14 dígitos de EAN.
 */
export function QrCodeInput({ onSubmit, autoFocus }: Props) {
  const [value, setValue] = useState("");
  const trimmed = value.trim();
  const result = trimmed.length >= 20 ? parseNfceQr(trimmed) : null;
  const valid = result?.ok === true;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Chave de acesso ou link da nota</Text>
      <View style={[styles.row, result && !valid && styles.rowInvalid]}>
        <MaterialCommunityIcons name="qrcode" size={18} color={colors.muted} />
        <TextInput
          value={value}
          onChangeText={setValue}
          placeholder="Cole o link do QR Code ou digite a chave de 44 caracteres"
          placeholderTextColor={colors.muted}
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoCorrect={false}
          multiline
          style={styles.input}
        />
      </View>
      {result ? (
        <Text style={[styles.feedback, { color: valid ? colors.green : colors.red }]}>
          {result.ok
            ? `${result.info.modelLabel} nº ${result.info.number} · ${result.info.uf} · ${String(result.info.month).padStart(2, "0")}/${result.info.year}`
            : result.message}
        </Text>
      ) : (
        <Text style={styles.helper}>A chave fica logo abaixo do QR Code, no rodapé do cupom.</Text>
      )}
      <Pressable
        disabled={!valid}
        onPress={() => onSubmit(trimmed)}
        style={[styles.button, !valid && styles.buttonDisabled]}
      >
        <Text style={styles.buttonText}>Usar esta nota</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: { color: "#C7D7CE", fontSize: 12, fontWeight: "700" },
  row: {
    minHeight: 64,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 9,
  },
  rowInvalid: { borderColor: colors.red },
  input: { flex: 1, color: colors.text, fontSize: 13, paddingTop: 0, paddingBottom: 10, minHeight: 40 },
  feedback: { fontSize: 11, fontWeight: "700" },
  helper: { color: colors.muted, fontSize: 11 },
  button: { marginTop: 6, minHeight: 46, borderRadius: 12, backgroundColor: colors.green, alignItems: "center", justifyContent: "center" },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: colors.background, fontWeight: "800", fontSize: 13 },
});
