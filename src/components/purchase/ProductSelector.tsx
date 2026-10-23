import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { Ref } from "react";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../theme/colors";
import type { ProductRecord } from "../../data/repository";

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  onSelectExisting: (product: ProductRecord) => void;
  products: ProductRecord[];
  error?: string;
  /** Permite à linha da compra focar o campo (ex.: produto não encontrado após o scan). */
  inputRef?: Ref<TextInput>;
};

/**
 * Campo "Produto" de uma linha da compra: sugere produtos já cadastrados
 * enquanto o usuário digita; se o nome não bater com nenhum, o item vira um
 * produto novo automaticamente ao salvar (ver `resolveProductId` na tela).
 */
export function ProductSelector({ value, onChangeText, onSelectExisting, products, error, inputRef }: Props) {
  const [focused, setFocused] = useState(false);
  const query = value.trim().toLocaleLowerCase("pt-BR");
  const suggestions = query.length > 0 ? products.filter((product) => product.name.toLocaleLowerCase("pt-BR").includes(query)).slice(0, 5) : [];
  const exactMatch = products.some((product) => product.name.toLocaleLowerCase("pt-BR") === query);

  return (
    <View style={styles.wrap}>
      <View style={[styles.inputRow, error ? styles.inputRowError : null]}>
        <MaterialCommunityIcons name="basket-outline" size={17} color={error ? colors.red : colors.muted} />
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 130)}
          placeholder="Ex.: Arroz 5kg"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {focused && suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          {suggestions.map((product) => (
            <Pressable
              key={product.id}
              onPress={() => {
                onChangeText(product.name);
                onSelectExisting(product);
              }}
              style={styles.suggestionRow}
            >
              <Text style={styles.suggestionText} numberOfLines={1}>
                {product.name}
              </Text>
              {product.unit ? <Text style={styles.suggestionUnit}>{product.unit}</Text> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
      {focused && value.trim().length > 0 && !exactMatch && suggestions.length === 0 ? <Text style={styles.newHint}>Produto novo — será cadastrado ao salvar.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  inputRow: { minHeight: 42, borderRadius: 11, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", paddingHorizontal: 10, gap: 7 },
  inputRowError: { borderColor: colors.red },
  input: { flex: 1, color: colors.text, fontSize: 13, paddingVertical: 9, fontWeight: "600" },
  errorText: { color: colors.red, fontSize: 10, marginTop: 3 },
  suggestions: { marginTop: 4, borderRadius: 11, backgroundColor: colors.surface3, borderWidth: 1, borderColor: colors.line, overflow: "hidden", position: "absolute", top: 44, left: 0, right: 0, zIndex: 20, elevation: 6 },
  suggestionRow: { minHeight: 38, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  suggestionText: { color: colors.text, fontSize: 12, flex: 1 },
  suggestionUnit: { color: colors.muted, fontSize: 10 },
  newHint: { color: colors.muted, fontSize: 10, marginTop: 3 },
});
