import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { dateBRToISO, formatDateBR, parseDateBR, todayBR } from "../lib/dates";
import { getDataRepository, type DataRepository, type ProductRecord, type StoreRecord } from "../data/repository";
import { StoreSelector } from "../components/purchase/StoreSelector";
import { PurchaseItemRow } from "../components/purchase/PurchaseItemRow";
import { PurchaseSummary } from "../components/purchase/PurchaseSummary";
import { BarcodeScanner } from "../components/barcode/BarcodeScanner";
import { Alert } from "react-native";
import { formatCnpj, parseNfceQr, type NfceInfo } from "../lib/nfce";
import { makeEmptyItem, parseLocaleNumber, itemSubtotal, type PurchaseItemDraft, type PurchaseItemErrors } from "../components/purchase/types";

type FormErrors = {
  store?: string;
  date?: string;
  items: Record<string, PurchaseItemErrors>;
};

function validate(store: string, date: string, items: PurchaseItemDraft[]): FormErrors {
  const errors: FormErrors = { items: {} };
  if (!store.trim()) errors.store = "Informe o supermercado.";
  if (!parseDateBR(date)) errors.date = "Informe uma data válida.";
  items.forEach((item) => {
    const itemErrors: PurchaseItemErrors = {};
    if (!item.productName.trim()) itemErrors.productName = "Informe o produto.";
    const quantity = parseLocaleNumber(item.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) itemErrors.quantity = "Deve ser maior que zero.";
    const unitPrice = parseLocaleNumber(item.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) itemErrors.unitPrice = "Informe um preço válido.";
    if (Object.keys(itemErrors).length > 0) errors.items[item.key] = itemErrors;
  });
  return errors;
}

const hasErrors = (errors: FormErrors) => Boolean(errors.store || errors.date || Object.keys(errors.items).length > 0);
const normalize = (value: string) => value.trim().toLocaleLowerCase("pt-BR");

async function resolveStoreId(repository: DataRepository, name: string, knownStores: StoreRecord[]): Promise<number> {
  const existing = knownStores.find((candidate) => normalize(candidate.name) === normalize(name));
  if (existing) return existing.id;
  const created = await repository.createStore({ name: name.trim() });
  return created.id;
}

/**
 * Tela real de registro de compra, aberta pelo botão "+" da barra inferior
 * (modo criação) ou a partir do detalhe de uma compra (modo edição, quando
 * `purchaseId` é informado). Usa `getDataRepository()` (a camada consolidada
 * na fase anterior) — nunca toca em AsyncStorage ou tRPC diretamente.
 */
export function NewPurchaseScreen({ purchaseId }: { purchaseId?: number } = {}) {
  const router = useRouter();
  const isEditing = purchaseId != null;

  const [repository, setRepository] = useState<DataRepository | null>(null);
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [store, setStore] = useState("");
  const [date, setDate] = useState(todayBR());
  const [items, setItems] = useState<PurchaseItemDraft[]>([makeEmptyItem()]);
  const [errors, setErrors] = useState<FormErrors>({ items: {} });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [calendarVisible, setCalendarVisible] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => parseDateBR(date) ?? new Date());
  const [qrScannerVisible, setQrScannerVisible] = useState(false);

  const [scannedNote, setScannedNote] = useState<NfceInfo | null>(null);

  const handleQrScanned = useCallback((content: string) => {
    setQrScannerVisible(false);

    const parsed = parseNfceQr(content);
    if (!parsed.ok) {
      Alert.alert("Não foi possível ler a nota", parsed.message, [{ text: "OK" }]);
      return;
    }

    const { info } = parsed;
    setScannedNote(info);

    const month = String(info.month).padStart(2, "0");
    const buttons = [
      ...(info.url
        ? [{ text: "Abrir nota no navegador", onPress: () => void Linking.openURL(info.url as string) }]
        : []),
      { text: "OK" },
    ];
    Alert.alert(
      "Nota fiscal identificada",
      `${info.modelLabel} nº ${info.number} · série ${info.series}\n` +
        `${info.uf} · emitida em ${month}/${info.year}\n` +
        `Emitente (CNPJ): ${formatCnpj(info.cnpj)}\n\n` +
        "Os itens ainda precisam ser conferidos e lançados manualmente.",
      buttons,
    );
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const repo = await getDataRepository();
        if (!active) return;
        setRepository(repo);
        const [storeList, productList] = await Promise.all([repo.listStores(), repo.listProducts()]);
        if (!active) return;
        setStores(storeList);
        setProducts(productList);

        if (isEditing) {
          const purchases = await repo.listPurchases();
          if (!active) return;
          const existing = purchases.find((candidate) => candidate.id === purchaseId);
          if (!existing) {
            setLoadError("Esta compra não foi encontrada. Ela pode ter sido excluída.");
            return;
          }
          const existingStore = storeList.find((candidate) => candidate.id === existing.storeId);
          setStore(existingStore?.name ?? "");
          setDate(formatDateBR(new Date(existing.date)));
          setItems(
            existing.items.length
              ? existing.items.map((item) => {
                  const product = productList.find((candidate) => candidate.id === item.productId);
                  return {
                    key: `${item.id}`,
                    productId: item.productId,
                    productName: product?.name ?? "",
                    quantity: String(item.quantity).replace(".", ","),
                    unitPrice: String(item.unitPrice).replace(".", ","),
                  };
                })
              : [makeEmptyItem()],
          );
        }
      } catch {
        if (active && isEditing) setLoadError("Não foi possível carregar esta compra. Tente novamente.");
        // Em modo criação, sem sugestões de autocomplete o cadastro manual continua funcionando normalmente.
      } finally {
        if (active) setCatalogLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isEditing, purchaseId]);

  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  }, [calendarMonth]);

  const total = useMemo(() => items.reduce((sum, item) => sum + itemSubtotal(item), 0), [items]);

  const updateItem = (key: string, next: PurchaseItemDraft) => {
    setItems((current) => current.map((item) => (item.key === key ? next : item)));
  };
  const removeItem = (key: string) => {
    setItems((current) => (current.length > 1 ? current.filter((item) => item.key !== key) : current));
  };
  const addItem = () => setItems((current) => [...current, makeEmptyItem()]);

  const handleSave = useCallback(async () => {
    // Guarda por ref (não só por state) para bloquear um segundo toque antes
    // mesmo do primeiro render de "saving" acontecer.
    if (savingRef.current) return;

    const nextErrors = validate(store, date, items);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      setSubmitError("Revise os campos destacados antes de salvar.");
      return;
    }
    if (!repository) {
      setSubmitError("Não foi possível conectar aos seus dados. Tente novamente em instantes.");
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSubmitError(null);

    try {
      const storeId = await resolveStoreId(repository, store, stores);

      let workingProducts = products;
      const resolvedItems: { productId: number; quantity: number; unitPrice: number }[] = [];
      for (const item of items) {
        let match = workingProducts.find((candidate) => normalize(candidate.name) === normalize(item.productName));
        if (!match) {
          match = await repository.createProduct({
            name: item.productName.trim(),
            category: "Outros",
            unit: "unidade",
            barcode: item.barcode,
          });
          workingProducts = [...workingProducts, match];
        }
        resolvedItems.push({ productId: match.id, quantity: parseLocaleNumber(item.quantity), unitPrice: parseLocaleNumber(item.unitPrice) });
      }

      const isoDate = dateBRToISO(date);
      if (!isoDate) throw new Error("Data inválida.");

      if (isEditing && purchaseId != null) {
        await repository.updatePurchase(purchaseId, { storeId, date: isoDate, items: resolvedItems });
      } else {
        await repository.createPurchase({ storeId, date: isoDate, items: resolvedItems });
      }
      setProducts(workingProducts);
      router.back();
    } catch (caught) {
      // Em caso de erro, os campos preenchidos permanecem exatamente como estavam.
      setSubmitError(caught instanceof Error ? caught.message : `Não foi possível ${isEditing ? "salvar as alterações" : "salvar a compra"}. Tente novamente.`);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [store, date, items, repository, stores, products, router, isEditing, purchaseId]);

  if (loadError) {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Fechar">
            <MaterialCommunityIcons name="close" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>Editar compra</Text>
          <View style={{ width: 34 }} />
        </View>
        <View style={styles.loadingRow}>
          <MaterialCommunityIcons name="alert-circle-outline" size={18} color={colors.red} />
          <Text style={[styles.loadingText, { color: colors.red }]}>{loadError}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Fechar">
            <MaterialCommunityIcons name="close" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>{isEditing ? "Editar compra" : "Nova compra"}</Text>
          <View style={{ width: 34 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {catalogLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={colors.green} />
              <Text style={styles.loadingText}>Carregando seus mercados e produtos...</Text>
            </View>
          ) : null}

          <StoreSelector value={store} onChangeText={setStore} stores={stores} error={errors.store} />
        
        {!isEditing && (
  <Pressable
    onPress={() => setQrScannerVisible(true)}
    style={styles.qrButton}
  >
    <MaterialCommunityIcons
      name="qrcode-scan"
      size={20}
      color={colors.bg}
    />
    <Text style={styles.qrButtonText}>
      Ler QR Code da nota fiscal
    </Text>
  </Pressable>
)}
          {scannedNote ? (
            <Text style={styles.scannedNote}>
              {`${scannedNote.modelLabel} nº ${scannedNote.number} · ${scannedNote.uf} · ${String(scannedNote.month).padStart(2, "0")}/${scannedNote.year} · CNPJ ${formatCnpj(scannedNote.cnpj)}`}
            </Text>
          ) : null}
          <Text style={[styles.label, { marginTop: 15 }]}>Data da compra</Text>
          <Pressable
            onPress={() => {
              setCalendarMonth(parseDateBR(date) ?? new Date());
              setCalendarVisible(true);
            }}
            style={[styles.dateInput, errors.date ? styles.dateInputError : null]}
          >
            <MaterialCommunityIcons name="calendar-month-outline" size={18} color={errors.date ? colors.red : colors.muted} />
            <Text style={styles.dateText}>{date || "Selecione uma data"}</Text>
            <MaterialCommunityIcons name="chevron-down" size={18} color={colors.muted} />
          </Pressable>
          {errors.date ? <Text style={styles.errorText}>{errors.date}</Text> : null}

          <Text style={[styles.sectionTitle, { marginTop: 22 }]}>Produtos</Text>
          {items.map((item, index) => (
            <PurchaseItemRow
              key={item.key}
              item={item}
              index={index}
              products={products}
              errors={errors.items[item.key]}
              canRemove={items.length > 1}
              onChange={(next) => updateItem(item.key, next)}
              onRemove={() => removeItem(item.key)}
            />
          ))}

          <Pressable onPress={addItem} style={styles.addItemButton}>
            <MaterialCommunityIcons name="plus" size={18} color={colors.green} />
            <Text style={styles.addItemText}>Adicionar outro item</Text>
          </Pressable>

          <View style={{ marginTop: 18 }}>
            <PurchaseSummary itemCount={items.length} total={total} />
          </View>

          {submitError ? (
            <View style={styles.submitErrorBox}>
              <MaterialCommunityIcons name="alert-circle-outline" size={17} color={colors.red} />
              <Text style={styles.submitErrorText}>{submitError}</Text>
            </View>
          ) : null}

          <Pressable onPress={() => { void handleSave(); }} disabled={saving} style={({ pressed }) => [styles.saveButton, pressed && !saving && styles.savePressed, saving && styles.saveDisabled]}>
            {saving ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <>
                <MaterialCommunityIcons name="check" size={19} color={colors.bg} />
                <Text style={styles.saveButtonText}>{isEditing ? "Salvar alterações" : "Salvar compra"}</Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={calendarVisible} transparent animationType="fade" onRequestClose={() => setCalendarVisible(false)}>
        <View style={styles.calendarBackdrop}>
          <View style={styles.calendarModal}>
            <View style={styles.calendarTitleRow}>
              <Text style={styles.calendarTitle}>Data da compra</Text>
              <Pressable onPress={() => setCalendarVisible(false)}>
                <MaterialCommunityIcons name="close" size={21} color={colors.muted} />
              </Pressable>
            </View>
            <View style={styles.calendarMonthRow}>
              <Pressable onPress={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))} style={styles.calendarArrow}>
                <MaterialCommunityIcons name="chevron-left" size={21} color={colors.text} />
              </Pressable>
              <Text style={styles.calendarMonth}>{calendarMonth.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</Text>
              <Pressable onPress={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))} style={styles.calendarArrow}>
                <MaterialCommunityIcons name="chevron-right" size={21} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.calendarGrid}>
              {["S", "T", "Q", "Q", "S", "S", "D"].map((day, index) => (
                <View key={`${day}-${index}`} style={styles.calendarDayCell}>
                  <Text style={styles.calendarWeekday}>{day}</Text>
                </View>
              ))}
              {calendarCells.map((day, index) => {
                const cellDate = day ? `${String(day).padStart(2, "0")}/${String(calendarMonth.getMonth() + 1).padStart(2, "0")}/${calendarMonth.getFullYear()}` : null;
                const selected = Boolean(cellDate && cellDate === date);
                return (
                  <Pressable
                    key={`day-${index}`}
                    disabled={!day}
                    onPress={() => {
                      if (cellDate) {
                        setDate(cellDate);
                        setCalendarVisible(false);
                      }
                    }}
                    style={[styles.calendarDayCell, selected && styles.calendarDaySelected]}
                  >
                    <Text style={[styles.calendarDayText, selected && styles.calendarDaySelectedText]}>{day ?? ""}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => {
                const today = new Date();
                setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                setDate(formatDateBR(today));
                setCalendarVisible(false);
              }}
              style={styles.todayButton}
            >
              <Text style={styles.todayButtonText}>Selecionar hoje</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <BarcodeScanner
        visible={qrScannerVisible}
        mode="qr"
        onClose={() => setQrScannerVisible(false)}
        onScanned={handleQrScanned}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18 },
  backButton: { width: 34, height: 34, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 17, fontWeight: "800" },
  content: { paddingHorizontal: 18, paddingBottom: 40, paddingTop: 6 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 },
  loadingText: { color: colors.muted, fontSize: 11 },
  label: { color: "#C7D7CE", fontSize: 12, fontWeight: "700", marginBottom: 7 },
  sectionTitle: { color: colors.text, fontSize: 14, fontWeight: "800", marginBottom: 10 },
  dateInput: { minHeight: 46, borderRadius: 13, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 9 },
  dateInputError: { borderColor: colors.red },
  dateText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "700" },
  errorText: { color: colors.red, fontSize: 11, marginTop: 4 },
  addItemButton: { minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: `${colors.green}45`, backgroundColor: colors.greenDark, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 2, marginBottom: 4 },
  addItemText: { color: colors.green, fontSize: 13, fontWeight: "800" },
  submitErrorBox: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, marginTop: 14, borderRadius: 12, backgroundColor: "#321B1A" },
  submitErrorText: { flex: 1, color: "#FFC0BD", fontSize: 12, lineHeight: 18 },
  saveButton: { minHeight: 54, borderRadius: 16, backgroundColor: colors.green, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, marginTop: 18 },
  savePressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  saveDisabled: { opacity: 0.65 },
  saveButtonText: { color: colors.bg, fontSize: 15, fontWeight: "800" },
  calendarBackdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20, backgroundColor: "#000B" },
  calendarModal: { width: "100%", maxWidth: 380, padding: 18, borderRadius: 21, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  calendarTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  calendarTitle: { color: colors.text, fontWeight: "800", fontSize: 16 },
  calendarMonthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  calendarMonth: { color: colors.text, fontWeight: "700", textTransform: "capitalize", fontSize: 13 },
  calendarArrow: { width: 36, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: colors.surface2 },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarDayCell: { width: `${100 / 7}%`, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 11 },
  calendarWeekday: { color: colors.muted, fontWeight: "800", fontSize: 10 },
  calendarDayText: { color: colors.text, fontSize: 12 },
  calendarDaySelected: { backgroundColor: colors.green },
  calendarDaySelectedText: { color: colors.bg, fontWeight: "900" },
  todayButton: { alignItems: "center", justifyContent: "center", height: 40, marginTop: 11, borderRadius: 11, backgroundColor: colors.greenDark },
  todayButtonText: { color: colors.green, fontSize: 12, fontWeight: "800" },
  qrButton: {
  minHeight: 48,
  borderRadius: 13,
  backgroundColor: colors.green,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  gap: 9,
  marginTop: 14,
},
scannedNote: { color: colors.muted, fontSize: 11, marginTop: 8, textAlign: "center" },
qrButtonText: {
  color: colors.bg,
  fontSize: 13,
  fontWeight: "800",
},
});
