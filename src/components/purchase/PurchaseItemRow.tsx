import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../theme/colors";
import type { ProductRecord } from "../../data/repository";
import { normalizeBarcode } from "../../lib/barcode";
import { BarcodeScanner } from "../barcode/BarcodeScanner";
import { ProductSelector } from "./ProductSelector";
import { formatCurrency, itemSubtotal, type PurchaseItemDraft, type PurchaseItemErrors } from "./types";

type Props = {
  item: PurchaseItemDraft;
  index: number;
  products: ProductRecord[];
  errors?: PurchaseItemErrors;
  canRemove: boolean;
  onChange: (next: PurchaseItemDraft) => void;
  onRemove: () => void;
};

export function PurchaseItemRow({ item, index, products, errors, canRemove, onChange, onRemove }: Props) {
  const subtotal = itemSubtotal(item);
  const [scannerOpen, setScannerOpen] = useState(false);

  const handleScanned = (code: string) => {
    setScannerOpen(false);
    const digits = normalizeBarcode(code);
    const match = products.find((product) => product.barcode && normalizeBarcode(product.barcode) === digits);
    if (match) {
      // Código já cadastrado: seleciona o produto existente (nunca duplica).
      onChange({ ...item, productName: match.name, productId: match.id, barcode: undefined });
    } else {
      // Código novo: guarda para virar o barcode do produto criado ao salvar a compra.
      onChange({ ...item, barcode: digits, productId: undefined });
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.indexLabel}>Item {index + 1}</Text>
        {canRemove ? (
          <Pressable onPress={onRemove} hitSlop={8} accessibilityLabel={`Remover item ${index + 1}`} style={styles.removeButton}>
            <MaterialCommunityIcons name="trash-can-outline" size={17} color={colors.red} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.selectorRow}>
        <View style={{ flex: 1 }}>
          <ProductSelector
            value={item.productName}
            onChangeText={(text) => onChange({ ...item, productName: text, productId: undefined })}
            onSelectExisting={(product: ProductRecord) => onChange({ ...item, productName: product.name, productId: product.id, barcode: undefined })}
            products={products}
            error={errors?.productName}
          />
        </View>
        <Pressable onPress={() => setScannerOpen(true)} style={styles.scanIconButton} accessibilityLabel="Escanear código de barras">
          <MaterialCommunityIcons name="barcode-scan" size={19} color={colors.green} />
        </Pressable>
      </View>
      {item.barcode ? (
        <Text style={styles.barcodeHint}>Código {item.barcode} — produto novo, digite o nome acima.</Text>
      ) : null}
      <BarcodeScanner visible={scannerOpen} onClose={() => setScannerOpen(false)} onScanned={handleScanned} />

      <View style={styles.row}>
        <View style={styles.quantityField}>
          <Text style={styles.smallLabel}>Quantidade</Text>
          <TextInput
            value={item.quantity}
            onChangeText={(text) => onChange({ ...item, quantity: text })}
            placeholder="1"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={[styles.numberInput, errors?.quantity ? styles.numberInputError : null]}
          />
          {errors?.quantity ? <Text style={styles.errorText}>{errors.quantity}</Text> : null}
        </View>
        <View style={styles.priceField}>
          <Text style={styles.smallLabel}>Preço unitário</Text>
          <View style={[styles.priceRow, errors?.unitPrice ? styles.numberInputError : null]}>
            <Text style={styles.currencyPrefix}>R$</Text>
            <TextInput
              value={item.unitPrice}
              onChangeText={(text) => onChange({ ...item, unitPrice: text })}
              placeholder="0,00"
              placeholderTextColor={colors.muted}
              keyboardType="decimal-pad"
              style={styles.priceInput}
            />
          </View>
          {errors?.unitPrice ? <Text style={styles.errorText}>{errors.unitPrice}</Text> : null}
        </View>
      </View>

      <View style={styles.subtotalRow}>
        <Text style={styles.subtotalLabel}>Subtotal</Text>
        <Text style={styles.subtotalValue}>{formatCurrency(subtotal)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 17, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, padding: 13, marginBottom: 12, gap: 10 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  indexLabel: { color: colors.muted, fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.4 },
  removeButton: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "#321B1A" },
  selectorRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  scanIconButton: { width: 42, height: 42, borderRadius: 11, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  barcodeHint: { color: colors.amber, fontSize: 10.5, fontWeight: "600" },
  row: { flexDirection: "row", gap: 10 },
  quantityField: { flex: 0.8 },
  priceField: { flex: 1.2 },
  smallLabel: { color: "#C7D7CE", fontSize: 11, fontWeight: "600", marginBottom: 6 },
  numberInput: { minHeight: 42, borderRadius: 11, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, color: colors.text, fontSize: 13, fontWeight: "700", paddingHorizontal: 11 },
  numberInputError: { borderColor: colors.red },
  priceRow: { minHeight: 42, borderRadius: 11, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", paddingHorizontal: 11, gap: 6 },
  currencyPrefix: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  priceInput: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "700", paddingVertical: 9 },
  errorText: { color: colors.red, fontSize: 10, marginTop: 3 },
  subtotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  subtotalLabel: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  subtotalValue: { color: colors.green, fontSize: 15, fontWeight: "800" },
});
