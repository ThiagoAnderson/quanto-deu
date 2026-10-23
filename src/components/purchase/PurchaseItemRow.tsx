import { useEffect, useRef, useState, type RefObject } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../theme/colors";
import type { ProductRecord } from "../../data/repository";
import { lookupOpenFoodFacts } from "../../lib/openFoodFacts";
import { formatPriceField, resolveScan, type ProductAutofill } from "../../lib/productLookup";
import { BarcodeScanner } from "../barcode/BarcodeScanner";
import { ProductSelector } from "./ProductSelector";
import { formatCurrency, itemSubtotal, type PurchaseItemDraft, type PurchaseItemErrors } from "./types";

type Props = {
  item: PurchaseItemDraft;
  index: number;
  products: ProductRecord[];
  /** Último preço unitário pago por produto (id -> preço), usado para sugerir o preço após o scan. */
  lastPrices?: Record<number, number>;
  errors?: PurchaseItemErrors;
  canRemove: boolean;
  onChange: (next: PurchaseItemDraft) => void;
  onRemove: () => void;
};

type ScanNotice =
  | { tone: "info" | "warn"; text: string }
  | null;

export function PurchaseItemRow({ item, index, products, lastPrices, errors, canRemove, onChange, onRemove }: Props) {
  const subtotal = itemSubtotal(item);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [lookingUp, setLookingUp] = useState(false);
  const [notice, setNotice] = useState<ScanNotice>(null);
  const nameInputRef = useRef<TextInput>(null);
  const quantityInputRef = useRef<TextInput>(null);
  const priceInputRef = useRef<TextInput>(null);
  // A busca online termina depois do render em que foi disparada: sem isto, `item`
  // estaria velho e sobrescreveria o que o usuário digitou nesse meio-tempo.
  const itemRef = useRef(item);
  itemRef.current = item;
  // Descarta resposta de busca antiga se o usuário escanear de novo ou sair da tela.
  const lookupIdRef = useRef(0);
  useEffect(() => () => void (lookupIdRef.current += 1), []);

  // O scanner (Modal) ainda está fechando; focar na hora falha no iOS/Android.
  const focusLater = (target: RefObject<TextInput | null>) => {
    setTimeout(() => target.current?.focus(), 350);
  };
  /** Próximo campo necessário: preço se ainda estiver vazio, senão quantidade. */
  const focusNext = (hasPrice: boolean) => focusLater(hasPrice ? quantityInputRef : priceInputRef);

  /** Aplica dados ao item sem sobrescrever o que o usuário já digitou no preço. */
  const applyAutofill = (data: ProductAutofill, extra: Partial<PurchaseItemDraft> = {}) => {
    const current = itemRef.current;
    onChange({
      ...current,
      productName: data.name || current.productName,
      barcode: data.barcode ?? current.barcode,
      category: data.category,
      brand: data.brand,
      packageSize: data.packageSize,
      unit: data.unit,
      unitPrice: current.unitPrice.trim() ? current.unitPrice : data.price != null ? formatPriceField(data.price) : current.unitPrice,
      ...extra,
    });
  };

  const handleScanned = (code: string) => {
    setScannerOpen(false);
    const lookupId = (lookupIdRef.current += 1);
    const resolution = resolveScan(code, { products, lastPrices });

    if (resolution.kind === "invalid") {
      setNotice({ tone: "warn", text: "Código não reconhecido — preencha os dados manualmente." });
      focusLater(nameInputRef);
      return;
    }

    if (resolution.kind === "known") {
      // Código já cadastrado: seleciona o produto existente (nunca duplica) e sugere o último preço.
      const { product, price, priceSource } = resolution;
      onChange({
        ...item,
        productName: product.name,
        productId: product.id,
        barcode: undefined,
        category: undefined,
        brand: undefined,
        packageSize: undefined,
        unit: undefined,
        unitPrice: item.unitPrice.trim() ? item.unitPrice : price != null ? formatPriceField(price) : item.unitPrice,
      });
      setNotice(
        price != null && !item.unitPrice.trim()
          ? { tone: "info", text: priceSource === "history" ? `Último preço pago: R$ ${formatPriceField(price)} — confira se mudou.` : `Preço do QR: R$ ${formatPriceField(price)}.` }
          : null,
      );
      focusNext(price != null || item.unitPrice.trim().length > 0);
      return;
    }

    if (resolution.kind === "payload") {
      // QR com os dados do produto: nada de rede.
      applyAutofill(resolution.data, { productId: undefined });
      setNotice({ tone: "info", text: "Dados lidos do QR Code — confira antes de salvar." });
      focusNext(resolution.data.price != null || itemRef.current.unitPrice.trim().length > 0);
      return;
    }

    // Código novo: guarda o código e tenta a base pública para preencher nome/marca/categoria.
    onChange({ ...itemRef.current, barcode: resolution.barcode, productId: undefined });
    setNotice(null);
    setLookingUp(true);
    void lookupOpenFoodFacts(resolution.barcode).then((result) => {
      if (lookupId !== lookupIdRef.current) return;
      setLookingUp(false);
      if (result.found) {
        applyAutofill(result.data, { productId: undefined });
        setNotice({ tone: "info", text: "Produto encontrado na Open Food Facts — confira os dados e informe o preço." });
        focusNext(itemRef.current.unitPrice.trim().length > 0);
      } else {
        setNotice({
          tone: "warn",
          text:
            result.reason === "network"
              ? "Sem conexão para buscar o produto — digite o nome para cadastrar."
              : "Produto não encontrado — digite o nome para cadastrar.",
        });
        focusLater(nameInputRef);
      }
    });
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
            inputRef={nameInputRef}
          />
        </View>
        <Pressable onPress={() => setScannerOpen(true)} style={styles.scanIconButton} accessibilityLabel="Escanear código de barras">
          <MaterialCommunityIcons name="barcode-scan" size={19} color={colors.green} />
        </Pressable>
      </View>
      {lookingUp ? (
        <View style={styles.noticeRow}>
          <ActivityIndicator size="small" color={colors.green} />
          <Text style={styles.noticeInfo}>Buscando produto…</Text>
        </View>
      ) : notice ? (
        <Text style={notice.tone === "warn" ? styles.barcodeHint : styles.noticeInfo}>{notice.text}</Text>
      ) : item.barcode && !item.productName.trim() ? (
        <Text style={styles.barcodeHint}>Código {item.barcode} — produto novo, digite o nome acima.</Text>
      ) : null}
      <BarcodeScanner visible={scannerOpen} onClose={() => setScannerOpen(false)} onScanned={handleScanned} />

      <View style={styles.row}>
        <View style={styles.quantityField}>
          <Text style={styles.smallLabel}>Quantidade</Text>
          <TextInput
            ref={quantityInputRef}
            value={item.quantity}
            onChangeText={(text) => onChange({ ...item, quantity: text })}
            placeholder="1"
            placeholderTextColor={colors.muted}
            selectTextOnFocus
            returnKeyType="next"
            onSubmitEditing={() => priceInputRef.current?.focus()}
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
              ref={priceInputRef}
              value={item.unitPrice}
              selectTextOnFocus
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
  noticeInfo: { color: colors.green, fontSize: 10.5, fontWeight: "600" },
  noticeRow: { flexDirection: "row", alignItems: "center", gap: 7 },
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
