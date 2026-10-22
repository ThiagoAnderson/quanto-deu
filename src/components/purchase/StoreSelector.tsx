import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../theme/colors";
import type { StoreRecord } from "../../data/repository";

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  stores: StoreRecord[];
  error?: string;
};

/** Campo "Supermercado" da compra: sugere mercados já usados antes; nome novo vira um mercado novo ao salvar. */
export function StoreSelector({ value, onChangeText, stores, error }: Props) {
  const [focused, setFocused] = useState(false);
  const query = value.trim().toLocaleLowerCase("pt-BR");
  const suggestions = stores.filter((store) => store.name.toLocaleLowerCase("pt-BR").includes(query)).slice(0, 5);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>Supermercado</Text>
      <View style={[styles.inputRow, error ? styles.inputRowError : null]}>
        <MaterialCommunityIcons name="storefront-outline" size={18} color={error ? colors.red : colors.muted} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 130)}
          placeholder="Ex.: Carrefour"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {focused && suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          {suggestions.map((store) => (
            <Pressable key={store.id} onPress={() => onChangeText(store.name)} style={styles.suggestionRow}>
              <Text style={styles.suggestionText}>{store.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {},
  label: { color: "#C7D7CE", fontSize: 12, fontWeight: "700", marginBottom: 7 },
  inputRow: { minHeight: 46, borderRadius: 13, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 9 },
  inputRowError: { borderColor: colors.red },
  input: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 10, fontWeight: "700" },
  errorText: { color: colors.red, fontSize: 11, marginTop: 4 },
  suggestions: { marginTop: 5, borderRadius: 13, backgroundColor: colors.surface3, borderWidth: 1, borderColor: colors.line, overflow: "hidden" },
  suggestionRow: { minHeight: 40, justifyContent: "center", paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  suggestionText: { color: colors.text, fontSize: 13, fontWeight: "600" },
});
