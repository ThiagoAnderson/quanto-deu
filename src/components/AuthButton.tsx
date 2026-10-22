import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../theme/colors";

type Props = { label: string; onPress: () => void; loading?: boolean; icon?: keyof typeof MaterialCommunityIcons.glyphMap; secondary?: boolean };

export function AuthButton({ label, onPress, loading = false, icon, secondary = false }: Props) {
  return (
    <Pressable disabled={loading} onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.secondary, pressed && styles.pressed, loading && styles.disabled]}>
      {loading ? <ActivityIndicator color={secondary ? colors.neon : colors.background} /> : (
        <View style={styles.content}>
          {icon ? <MaterialCommunityIcons name={icon} size={18} color={secondary ? colors.neon : colors.background} /> : null}
          <Text style={[styles.label, secondary && styles.secondaryLabel]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 51, alignItems: "center", justifyContent: "center", paddingHorizontal: 18, borderRadius: 14, backgroundColor: colors.neon },
  secondary: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  label: { color: colors.background, fontSize: 14, fontWeight: "800" },
  secondaryLabel: { color: colors.neon },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.65 },
});
