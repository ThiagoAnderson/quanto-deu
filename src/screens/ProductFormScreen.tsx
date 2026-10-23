import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { getDataRepository, type ProductRecord, type StoreRecord } from "../data/repository";
import { getBarcodeType, isValidBarcode, normalizeBarcode } from "../lib/barcode";
import { BarcodeInput } from "../components/barcode/BarcodeInput";
import { BarcodeScanner } from "../components/barcode/BarcodeScanner";
import { ProductImagePicker } from "../components/product/ProductImagePicker";
import { resolveProductImageUri } from "../services/productImageStorage";
import { StoreSelector } from "../components/purchase/StoreSelector";
import { formatCurrency, parseLocaleNumber } from "../components/purchase/types";
import { findProductByBarcode, parseProductPayload, type ProductAutofill } from "../lib/productLookup";
import { lookupOpenFoodFacts } from "../lib/openFoodFacts";
import { Alert } from "../lib/alert";

/** Consulta o Open Food Facts. Devolve null se o produto não existe; lança se a rede falhou. */
async function lookupProductByBarcode(code: string): Promise<ProductAutofill | null> {
  const result = await lookupOpenFoodFacts(code);
  if (result.found) return result.data;
  if (result.reason === "network") throw new Error("network");
  return null;
}

const CATEGORIES = ["Alimentos", "Limpeza", "Higiene", "Bebidas", "Outros"];

type Props = { mode: "create" | "edit"; productId?: number; initialBarcode?: string };

export function ProductFormScreen({ mode, productId, initialBarcode }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const [allProducts, setAllProducts] = useState<ProductRecord[]>([]);
  const [stores, setStores] = useState<StoreRecord[]>([]);

  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [barcode, setBarcode] = useState(initialBarcode ? normalizeBarcode(initialBarcode) : "");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [wantsPrice, setWantsPrice] = useState(false);
  const [price, setPrice] = useState("");
  const [storeName, setStoreName] = useState("");

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<"barcode" | "qr">("barcode");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [barcodeConflict, setBarcodeConflict] = useState<ProductRecord | null>(null);
  const [nameError, setNameError] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    void (async () => {
      const repo = await getDataRepository();
      const [products, storeList] = await Promise.all([repo.listProducts(), repo.listStores()]);
      if (!active) return;
      setAllProducts(products);
      setStores(storeList);
      if (mode === "edit" && productId != null) {
        const current = products.find((product) => product.id === productId);
        if (current) {
          setName(current.name);
          setBrand(current.brand ?? "");
          setCategory(current.category ?? CATEGORIES[0]);
          setBarcode(current.barcode ?? "");
          setPhotoUri(current.imageUri ?? null);
          setNotes(current.notes ?? "");
        }
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [mode, productId]);

  // Sempre que o código de barras muda, verifica se já pertence a outro produto.
  useEffect(() => {
    const digits = normalizeBarcode(barcode);
    if (!digits || !isValidBarcode(digits)) {
      setBarcodeConflict(null);
      return;
    }
    const existing = allProducts.find((product) => product.barcode && normalizeBarcode(product.barcode) === digits && product.id !== productId);
    setBarcodeConflict(existing ?? null);
  }, [barcode, allProducts, productId]);

  const barcodeDigits = normalizeBarcode(barcode);
  const barcodeIsFilled = barcodeDigits.length > 0;
  const barcodeIsValid = !barcodeIsFilled || isValidBarcode(barcodeDigits);

  const priceValue = useMemo(() => parseLocaleNumber(price), [price]);
  const priceValid = !wantsPrice || (Number.isFinite(priceValue) && priceValue > 0 && storeName.trim().length > 0);

  const applyLookupData = (data: ProductAutofill, fallbackBarcode?: string) => {
    if (data.name) setName(data.name);
    if (data.brand) setBrand(data.brand);
    if (data.category) {
      const normalized = CATEGORIES.find((item) => item.toLocaleLowerCase("pt-BR") === data.category?.toLocaleLowerCase("pt-BR"));
      if (normalized) setCategory(normalized);
    }
    if (data.barcode || fallbackBarcode) setBarcode(data.barcode || fallbackBarcode || "");
    if (data.packageSize) setNotes((current) => current.trim() ? `${current.trim()}\nEmbalagem: ${data.packageSize}` : `Embalagem: ${data.packageSize}`);
  };

  const handleScanned = async (code: string, modeOverride?: "barcode" | "qr") => {
    const activeScannerMode = modeOverride ?? scannerMode;
    setScannerOpen(false);
    setLookupMessage("");

    if (activeScannerMode === "qr") {
      const qrData = parseProductPayload(code);
      if (qrData) {
        applyLookupData(qrData);
        setLookupMessage(qrData.name ? "Dados do produto preenchidos pelo QR Code." : "QR Code lido. Confira os campos e complete o que faltar.");
      } else {
        Alert.alert("QR Code não reconhecido", "Esse QR Code não contém um cadastro de produto em JSON. Para notas fiscais, use a leitura específica da nota.");
      }
      return;
    }

    const digits = normalizeBarcode(code);
    setBarcode(digits);
    const localProduct = findProductByBarcode(allProducts, digits);
    if (localProduct) {
      applyLookupData({ name: localProduct.name, brand: localProduct.brand ?? undefined, category: localProduct.category ?? undefined, barcode: digits });
      setLookupMessage("Produto encontrado no seu cadastro.");
      return;
    }

    setLookupLoading(true);
    try {
      const externalProduct = await lookupProductByBarcode(digits);
      if (externalProduct) {
        applyLookupData(externalProduct, digits);
        setLookupMessage(externalProduct.name ? "Produto encontrado na base pública. Confira os dados antes de salvar." : "Código encontrado. Complete os dados que faltarem.");
      } else {
        setLookupMessage("Produto não encontrado. Preencha os dados manualmente para cadastrá-lo.");
        Alert.alert("Produto não encontrado", "Não encontramos esse código no seu cadastro nem na base pública. Você pode preencher os dados manualmente.");
      }
    } catch {
      setLookupMessage("Não foi possível consultar a base pública. Você pode preencher os dados manualmente.");
    } finally {
      setLookupLoading(false);
    }
  };

  const submitBarcode = (code: string) => {
    void handleScanned(code, "barcode");
  };

  const goToConflict = () => {
    if (!barcodeConflict) return;
    router.replace({ pathname: "/produto/[id]", params: { id: String(barcodeConflict.id) } });
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError("Informe o nome do produto.");
      return;
    }
    if (!barcodeIsValid) {
      Alert.alert("Código de barras inválido", "Confira os dígitos ou deixe o campo em branco.");
      return;
    }
    if (barcodeConflict) {
      Alert.alert("Código já cadastrado", `Esse código de barras já pertence a "${barcodeConflict.name}". Abra o produto existente em vez de criar um novo.`, [
        { text: "OK" },
      ]);
      return;
    }
    if (wantsPrice && !priceValid) {
      Alert.alert("Preço incompleto", "Informe um preço válido e o mercado onde foi encontrado.");
      return;
    }

    setSaving(true);
    try {
      const finalImageUri = photoUri ? await resolveProductImageUri(photoUri) : undefined;
      const repo = await getDataRepository();
      const input = {
        name: trimmedName,
        brand: brand.trim() || undefined,
        category,
        barcode: barcodeIsFilled ? barcodeDigits : null,
        imageUri: finalImageUri ?? null,
        notes: notes.trim() || null,
      };

      let savedProductId = productId;
      if (mode === "edit" && productId != null) {
        await repo.updateProduct(productId, input);
      } else {
        const created = await repo.createProduct(input);
        savedProductId = created.id;
      }

      if (wantsPrice && savedProductId != null && priceValid) {
        const trimmedStore = storeName.trim();
        let store = stores.find((candidate) => candidate.name.toLocaleLowerCase("pt-BR") === trimmedStore.toLocaleLowerCase("pt-BR"));
        if (!store) store = await repo.createStore({ name: trimmedStore });
        await repo.createPurchase({
          storeId: store.id,
          date: new Date().toISOString(),
          items: [{ productId: savedProductId, quantity: 1, unitPrice: priceValue }],
        });
      }

      router.back();
    } catch (error) {
      Alert.alert("Não foi possível salvar", error instanceof Error ? error.message : "Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Voltar">
            <MaterialCommunityIcons name="arrow-left" size={23} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>{mode === "edit" ? "Editar produto" : "Novo produto"}</Text>
          <View style={{ width: 23 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ProductImagePicker uri={photoUri} category={category} onChange={setPhotoUri} />

          <Field label="Nome do produto" error={nameError}>
            <TextInput
              value={name}
              onChangeText={(text) => {
                setName(text);
                if (text.trim()) setNameError(undefined);
              }}
              placeholder="Ex.: Arroz tipo 1"
              placeholderTextColor={colors.muted}
              style={styles.input}
            />
          </Field>

          <Field label="Marca (opcional)">
            <TextInput value={brand} onChangeText={setBrand} placeholder="Ex.: Tio João" placeholderTextColor={colors.muted} style={styles.input} />
          </Field>

          <Field label="Categoria">
            <View style={styles.chipsRow}>
              {CATEGORIES.map((option) => (
                <Pressable
                  key={option}
                  onPress={() => setCategory(option)}
                  style={[styles.chip, category === option && styles.chipActive]}
                  accessibilityRole="button"
                  accessibilityLabel={`Categoria ${option}`}
                  accessibilityState={{ selected: category === option }}
                >
                  <Text style={[styles.chipText, category === option && styles.chipTextActive]}>{option}</Text>
                </Pressable>
              ))}
            </View>
          </Field>

          <View style={styles.fieldBlock}>
            <View style={styles.barcodeHeaderRow}>
              <Text style={styles.label}>Código de barras (opcional)</Text>
              <Pressable onPress={() => { setScannerMode("barcode"); setScannerOpen(true); }} style={styles.scanButton} accessibilityRole="button" accessibilityLabel="Escanear código de barras com a câmera">
                <MaterialCommunityIcons name="barcode-scan" size={15} color={colors.background} />
                <Text style={styles.scanButtonText}>Escanear código</Text>
              </Pressable>
            </View>
            <BarcodeInput initialValue={barcode} onSubmit={submitBarcode} />
            <Pressable onPress={() => { setScannerMode("qr"); setScannerOpen(true); }} style={styles.qrButton} accessibilityRole="button" accessibilityLabel="Ler QR Code com dados do produto">
              <MaterialCommunityIcons name="qrcode-scan" size={16} color={colors.green} />
              <Text style={styles.qrButtonText}>Ler QR Code de produto</Text>
            </Pressable>
            {lookupLoading ? <View style={styles.lookupRow}><ActivityIndicator size="small" color={colors.green} /><Text style={styles.lookupText}>Buscando produto pelo código...</Text></View> : null}
            {!!lookupMessage && !lookupLoading ? <Text style={styles.lookupText}>{lookupMessage}</Text> : null}
            {barcodeConflict ? (
              <Pressable
                onPress={goToConflict}
                style={styles.conflictBox}
                accessibilityRole="button"
                accessibilityLabel={`Já existe ${barcodeConflict.name} com esse código. Abrir produto existente`}
              >
                <MaterialCommunityIcons name="alert-circle-outline" size={16} color={colors.amber} />
                <Text style={styles.conflictText}>
                  Já existe "{barcodeConflict.name}" com esse código. Toque para abrir o produto existente.
                </Text>
              </Pressable>
            ) : barcodeIsFilled && isValidBarcode(barcodeDigits) ? (
              <Text style={styles.barcodeOk}>
                {getBarcodeType(barcodeDigits)} pronto para salvar
              </Text>
            ) : null}
          </View>

          <Field label="Observação (opcional)">
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Ex.: embalagem promocional, validade curta..."
              placeholderTextColor={colors.muted}
              style={[styles.input, styles.inputMultiline]}
              multiline
            />
          </Field>

          <Pressable
            onPress={() => setWantsPrice((current) => !current)}
            style={styles.toggleRow}
            accessibilityRole="checkbox"
            accessibilityLabel="Já sei o preço agora — registrar uma compra também"
            accessibilityState={{ checked: wantsPrice }}
          >
            <MaterialCommunityIcons name={wantsPrice ? "checkbox-marked" : "checkbox-blank-outline"} size={20} color={colors.green} />
            <Text style={styles.toggleText}>Já sei o preço agora — registrar uma compra também</Text>
          </Pressable>

          {wantsPrice ? (
            <View style={styles.priceBlock}>
              <Field label="Preço pago">
                <TextInput
                  value={price}
                  onChangeText={setPrice}
                  placeholder="0,00"
                  placeholderTextColor={colors.muted}
                  keyboardType="decimal-pad"
                  style={styles.input}
                />
              </Field>
              <StoreSelector value={storeName} onChangeText={setStoreName} stores={stores} />
              {Number.isFinite(priceValue) && priceValue > 0 ? (
                <Text style={styles.pricePreview}>Isso registra uma compra de {formatCurrency(priceValue)} hoje.</Text>
              ) : null}
            </View>
          ) : null}

          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            accessibilityRole="button"
            accessibilityLabel={mode === "edit" ? "Salvar alterações do produto" : "Salvar produto"}
            accessibilityState={{ disabled: saving, busy: saving }}
          >
            {saving ? <ActivityIndicator color={colors.background} /> : <Text style={styles.saveButtonText}>Salvar produto</Text>}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <BarcodeScanner visible={scannerOpen} mode={scannerMode} onClose={() => setScannerOpen(false)} onScanned={(code) => void handleScanned(code)} />
    </SafeAreaView>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingTop: 8, paddingBottom: 14 },
  headerTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  content: { paddingHorizontal: 18, paddingBottom: 40, gap: 15 },
  fieldBlock: { gap: 7 },
  label: { color: "#C7D7CE", fontSize: 12, fontWeight: "700" },
  input: { minHeight: 46, borderRadius: 13, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 13, color: colors.text, fontSize: 14 },
  inputMultiline: { minHeight: 72, textAlignVertical: "top", paddingTop: 12 },
  errorText: { color: colors.red, fontSize: 11 },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.greenDark, borderColor: colors.green },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  chipTextActive: { color: colors.green },
  barcodeHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  scanButton: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.green, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  scanButtonText: { color: colors.background, fontSize: 11, fontWeight: "800" },
  conflictBox: { flexDirection: "row", gap: 8, alignItems: "flex-start", backgroundColor: `${colors.amber}18`, borderColor: `${colors.amber}45`, borderWidth: 1, borderRadius: 11, padding: 10 },
  conflictText: { color: colors.amber, fontSize: 11, flex: 1, lineHeight: 16, fontWeight: "600" },
  barcodeOk: { color: colors.green, fontSize: 11, fontWeight: "700" },
  qrButton: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 7, paddingVertical: 7 },
  qrButtonText: { color: colors.green, fontSize: 12, fontWeight: "700" },
  lookupRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  lookupText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  toggleText: { color: colors.text, fontSize: 12.5, fontWeight: "600", flex: 1 },
  priceBlock: { gap: 12, backgroundColor: colors.surface, borderRadius: 15, padding: 13, borderWidth: 1, borderColor: colors.border },
  pricePreview: { color: colors.muted, fontSize: 11 },
  saveButton: { minHeight: 52, borderRadius: 15, backgroundColor: colors.green, alignItems: "center", justifyContent: "center", marginTop: 6 },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: colors.background, fontSize: 15, fontWeight: "800" },
});
