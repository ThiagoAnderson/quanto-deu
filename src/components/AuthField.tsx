import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../theme/colors";

type Props = {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  placeholder?: string;
  value: string;
  onChangeText: (text: string) => void;
  password?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  autoComplete?: TextInputProps["autoComplete"];
  textContentType?: TextInputProps["textContentType"];
  returnKeyType?: TextInputProps["returnKeyType"];
  onSubmitEditing?: () => void;
  error?: string;
};

/**
 * Campo de formulário usado nas telas de autenticação (login, cadastro,
 * recuperação de senha). Fonte única de estilo para inputs de auth —
 * deriva do mesmo `src/theme/colors` usado por `AuthButton`.
 */
export function AuthField({
  label,
  icon,
  placeholder,
  value,
  onChangeText,
  password = false,
  keyboardType,
  autoCapitalize,
  autoComplete,
  textContentType,
  returnKeyType,
  onSubmitEditing,
  error,
}: Props) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(password);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.field, focused && styles.fieldFocused, error && styles.fieldError]}>
        <MaterialCommunityIcons name={icon} size={18} color={focused ? colors.neon : colors.textMuted} />
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={hidden}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          textContentType={textContentType}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {password ? (
          <Pressable
            onPress={() => setHidden((current) => !current)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Mostrar senha" : "Ocultar senha"}
          >
            <MaterialCommunityIcons name={hidden ? "eye-outline" : "eye-off-outline"} size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 7 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 51,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
  },
  fieldFocused: { borderColor: colors.neon },
  fieldError: { borderColor: colors.error },
  input: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 12 },
  errorText: { color: colors.error, fontSize: 11, marginLeft: 2 },
});
