import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { formatDateBR } from "../lib/dates";
import { formatCurrency } from "../components/purchase/types";
import {
  calculateBasketPrice,
  compareProductPrices,
  getAvailableStoresForProduct,
  type BasketPriceRecord,
  type BasketStoreTotal,
  type ProductPriceComparisonEntry,
  type StorePriceRecord,
} from "@/lib/prices";
import { getDataRepository, type ProductRecord } from "../data/repository";

type Tab = "Produto" | "Cesta";
type LoadState = "loading" | "ready" | "error";

const normalize = (value: string) => value.trim().toLocaleLowerCase("pt-BR");

/**
 * Comparação real de preços (Fase 6): "Comparar Produto" (um produto, todos
 * os mercados onde já foi comprado) e "Comparar Cesta" (vários produtos,
 * total estimado por mercado). Tudo derivado de `repository.ts` — nenhum
 * preço inventado; mercado sem registro nunca vira R$ 0.
 */
export function CompareScreen({ initialProductId }: { initialProductId?: number } = {}) {
  const [tab, setTab] = useState<Tab>("Produto");
  const [state, setState] = useState<LoadState>("loading");
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [basketRecords, setBasketRecords] = useState<BasketPriceRecord[]>([]);

  const [search, setSearch] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<number | null>(initialProductId ?? null);
  const [basketProductIds, setBasketProductIds] = useState<number[]>([]);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const repo = await getDataRepository();
      const [productList, purchases, stores] = await Promise.all([repo.listProducts(), repo.listPurchases(), repo.listStores()]);
      const storeById = new Map(stores.map((store) => [store.id, store]));

      const records: BasketPriceRecord[] = purchases.flatMap((purchase) =>
        purchase.items.map((item) => ({
          productId: item.productId,
          storeId: purchase.storeId,
          storeName: storeById.get(purchase.storeId)?.name ?? "Mercado",
          unitPrice: item.unitPrice,
          date: purchase.date,
        })),
      );

      setProducts(productList);
      setBasketRecords(records);
      setSelectedProductId((current) => current ?? productList[0]?.id ?? null);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filteredProducts = useMemo(() => {
    const query = normalize(search);
    if (!query) return products;
    return products.filter((product) => normalize(product.name).includes(query));
  }, [products, search]);

  const productComparison: ProductPriceComparisonEntry[] = useMemo(() => {
    if (selectedProductId == null) return [];
    const records: StorePriceRecord[] = basketRecords
      .filter((record) => record.productId === selectedProductId)
      .map((record) => ({ storeId: record.storeId, storeName: record.storeName, unitPrice: record.unitPrice, date: record.date }));
    return compareProductPrices(records);
  }, [basketRecords, selectedProductId]);

  const basketResult: BasketStoreTotal[] = useMemo(() => calculateBasketPrice(basketProductIds, basketRecords), [basketProductIds, basketRecords]);

  const availabilityMatrix = useMemo(() => {
    const storeNames = new Map<number, string>();
    const available = new Set<string>();
    for (const productId of basketProductIds) {
      const records: StorePriceRecord[] = basketRecords
        .filter((record) => record.productId === productId)
        .map((record) => ({ storeId: record.storeId, storeName: record.storeName, unitPrice: record.unitPrice, date: record.date }));
      for (const store of getAvailableStoresForProduct(records)) {
        storeNames.set(store.storeId, store.storeName);
        available.add(`${productId}:${store.storeId}`);
      }
    }
    return { stores: [...storeNames.entries()].map(([storeId, storeName]) => ({ storeId, storeName })), available };
  }, [basketRecords, basketProductIds]);

  const toggleBasketProduct = (id: number) => {
    setBasketProductIds((current) => (current.includes(id) ? current.filter((productId) => productId !== id) : [...current, id]));
  };

  const productNameById = useMemo(() => new Map(products.map((product) => [product.id, product.name])), [products]);
  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null;
  const lowestProductPrice = productComparison[0]?.price;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.headerBlock}>
        <Text style={styles.title}>Comparar Preços</Text>
        <Text style={styles.subtitle}>Encontre o menor preço registrado</Text>
        <View style={styles.segment}>
          <Pressable
            onPress={() => setTab("Produto")}
            style={[styles.segmentButton, tab === "Produto" && styles.segmentActive]}
            accessibilityRole="tab"
            accessibilityLabel="Comparar um produto entre mercados"
            accessibilityState={{ selected: tab === "Produto" }}
          >
            <Text style={[styles.segmentText, tab === "Produto" && styles.segmentTextActive]}>Produto</Text>
          </Pressable>
          <Pressable
            onPress={() => setTab("Cesta")}
            style={[styles.segmentButton, tab === "Cesta" && styles.segmentActive]}
            accessibilityRole="tab"
            accessibilityLabel="Comparar uma cesta de produtos entre mercados"
            accessibilityState={{ selected: tab === "Cesta" }}
          >
            <Text style={[styles.segmentText, tab === "Cesta" && styles.segmentTextActive]}>Cesta</Text>
          </Pressable>
        </View>
      </View>

      {state === "loading" ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.green} />
        </View>
      ) : state === "error" ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="alert-circle-outline" size={30} color={colors.red} />
          <Text style={styles.emptyTitle}>Não foi possível carregar</Text>
          <Pressable onPress={() => void load()} style={styles.retryButton} accessibilityRole="button" accessibilityLabel="Tentar carregar a comparação novamente">
            <Text style={styles.retryText}>Tentar de novo</Text>
          </Pressable>
        </View>
      ) : products.length === 0 ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="basket-outline" size={30} color={colors.muted} />
          <Text style={styles.emptyTitle}>Nenhum produto cadastrado ainda</Text>
          <Text style={styles.emptyDetail}>Registre uma compra no botão + para começar a comparar.</Text>
        </View>
      ) : tab === "Produto" ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.searchBar}>
            <MaterialCommunityIcons name="magnify" size={19} color={colors.muted} />
            <TextInput value={search} onChangeText={setSearch} placeholder="Buscar produto..." placeholderTextColor={colors.muted} style={styles.searchInput} />
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pickerRow}>
            {filteredProducts.map((product) => (
              <Pressable
                key={product.id}
                onPress={() => setSelectedProductId(product.id)}
                style={[styles.pill, selectedProductId === product.id && styles.pillActive]}
                accessibilityRole="button"
                accessibilityLabel={`Comparar preços de ${product.name}`}
                accessibilityState={{ selected: selectedProductId === product.id }}
              >
                <Text style={[styles.pillText, selectedProductId === product.id && styles.pillTextActive]} numberOfLines={1}>{product.name}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {selectedProduct ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{selectedProduct.name}</Text>
              {productComparison.length === 0 ? (
                <View style={styles.emptyInline}>
                  <MaterialCommunityIcons name="history" size={24} color={colors.muted} />
                  <Text style={styles.emptyDetail}>Ainda não há compras registradas deste produto em nenhum mercado.</Text>
                </View>
              ) : (
                productComparison.map((entry) => {
                  const isLowest = entry.price === lowestProductPrice;
                  return (
                    <View key={entry.storeId} style={[styles.offerRow, isLowest && styles.offerRowBest]}>
                      <View style={[styles.offerDot, isLowest && styles.offerDotBest]}>
                        <MaterialCommunityIcons name="storefront-outline" size={15} color={isLowest ? colors.bg : colors.muted} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.offerStore} numberOfLines={1}>{entry.storeName}</Text>
                        <Text style={styles.offerDate}>{formatDateBR(new Date(entry.date))}</Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={[styles.offerPrice, isLowest && styles.offerPriceBest]}>{formatCurrency(entry.price)}</Text>
                        {entry.variationPercent != null ? (
                          <Text style={[styles.offerVariation, { color: entry.variationPercent > 0 ? colors.red : colors.green }]}>
                            {entry.variationPercent > 0 ? "+" : ""}{entry.variationPercent.toFixed(1)}%
                          </Text>
                        ) : null}
                      </View>
                      {isLowest ? <Text style={styles.bestTag}>Melhor</Text> : null}
                    </View>
                  );
                })
              )}
            </View>
          ) : null}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionLabel}>Selecione os produtos da cesta</Text>
          <View style={styles.basketPicker}>
            {products.map((product) => {
              const selected = basketProductIds.includes(product.id);
              return (
                <Pressable
                  key={product.id}
                  onPress={() => toggleBasketProduct(product.id)}
                  style={[styles.basketItem, selected && styles.basketItemActive]}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${product.name}, incluir na cesta`}
                  accessibilityState={{ checked: selected }}
                >
                  {selected ? <MaterialCommunityIcons name="check" size={15} color={colors.bg} /> : null}
                  <Text style={[styles.basketItemText, selected && styles.basketItemTextActive]} numberOfLines={1}>{product.name}</Text>
                </Pressable>
              );
            })}
          </View>

          {basketProductIds.length === 0 ? (
            <View style={styles.emptyInline}>
              <MaterialCommunityIcons name="cart-outline" size={24} color={colors.muted} />
              <Text style={styles.emptyDetail}>Escolha um ou mais produtos acima para comparar o total por mercado.</Text>
            </View>
          ) : basketResult.length === 0 ? (
            <View style={styles.emptyInline}>
              <MaterialCommunityIcons name="history" size={24} color={colors.muted} />
              <Text style={styles.emptyDetail}>Não há registro suficiente: nenhum desses produtos tem compra registrada ainda.</Text>
            </View>
          ) : (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Total estimado por mercado</Text>
                {basketResult.map((row) => (
                  <View key={row.storeId} style={[styles.basketRow, row.total !== null && row.total === lowestCompleteTotal(basketResult) && styles.offerRowBest]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.offerStore} numberOfLines={1}>{row.storeName}</Text>
                      {row.total === null ? (
                        <Text style={styles.missingText} numberOfLines={2}>
                          Preço indisponível — falta: {row.missingProductIds.map((id) => productNameById.get(id) ?? "produto").join(", ")}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.offerPrice, row.total === null && styles.offerPriceMissing]}>{row.total !== null ? formatCurrency(row.total) : "—"}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Quais produtos têm preço em cada mercado</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View>
                    <View style={styles.matrixRow}>
                      <View style={styles.matrixLabelCell} />
                      {availabilityMatrix.stores.map((store) => (
                        <View key={store.storeId} style={styles.matrixCell}>
                          <Text style={styles.matrixHeaderText} numberOfLines={2}>{store.storeName}</Text>
                        </View>
                      ))}
                    </View>
                    {basketProductIds.map((productId) => (
                      <View key={productId} style={styles.matrixRow}>
                        <View style={styles.matrixLabelCell}>
                          <Text style={styles.matrixLabelText} numberOfLines={1}>{productNameById.get(productId) ?? "Produto"}</Text>
                        </View>
                        {availabilityMatrix.stores.map((store) => {
                          const hasPrice = availabilityMatrix.available.has(`${productId}:${store.storeId}`);
                          return (
                            <View key={store.storeId} style={styles.matrixCell}>
                              <MaterialCommunityIcons name={hasPrice ? "check-circle" : "close-circle-outline"} size={17} color={hasPrice ? colors.green : colors.muted} />
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </View>
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function lowestCompleteTotal(rows: BasketStoreTotal[]): number | null {
  const complete = rows.filter((row): row is BasketStoreTotal & { total: number } => row.total !== null);
  if (complete.length === 0) return null;
  return Math.min(...complete.map((row) => row.total));
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  headerBlock: { paddingHorizontal: 18, paddingTop: 6 },
  title: { color: colors.text, fontSize: 20, fontWeight: "900" },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 3, marginBottom: 16 },
  segment: { flexDirection: "row", backgroundColor: colors.surface2, borderRadius: 13, padding: 4, gap: 4 },
  segmentButton: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  segmentActive: { backgroundColor: colors.green },
  segmentText: { color: colors.muted, fontSize: 13, fontWeight: "800" },
  segmentTextActive: { color: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 30 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 4 },
  emptyDetail: { color: colors.muted, fontSize: 12, textAlign: "center" },
  retryButton: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.surface2 },
  retryText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  content: { paddingHorizontal: 18, paddingBottom: 40, paddingTop: 10 },
  searchBar: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 46, borderRadius: 13, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, marginBottom: 14 },
  searchInput: { flex: 1, color: colors.text, fontSize: 14 },
  pickerRow: { gap: 8, paddingBottom: 4 },
  pill: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, maxWidth: 180 },
  pillActive: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  pillTextActive: { color: colors.bg },
  card: { marginTop: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, padding: 14 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginBottom: 12 },
  emptyInline: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 22 },
  offerRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.line },
  offerRowBest: { borderRadius: 12, paddingHorizontal: 8, backgroundColor: `${colors.green}14`, borderBottomWidth: 0 },
  offerDot: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.surface3, alignItems: "center", justifyContent: "center" },
  offerDotBest: { backgroundColor: colors.green },
  offerStore: { color: colors.text, fontSize: 13, fontWeight: "700" },
  offerDate: { color: colors.muted, fontSize: 11, marginTop: 2 },
  offerPrice: { color: colors.text, fontSize: 15, fontWeight: "800" },
  offerPriceBest: { color: colors.green },
  offerPriceMissing: { color: colors.muted, fontSize: 13 },
  offerVariation: { fontSize: 10, fontWeight: "700", marginTop: 2 },
  bestTag: { position: "absolute", top: 6, right: 8, color: colors.green, fontSize: 9, fontWeight: "900" },
  missingText: { color: colors.muted, fontSize: 11, marginTop: 3, lineHeight: 15 },
  sectionLabel: { color: colors.text, fontSize: 13, fontWeight: "800", marginBottom: 10 },
  basketPicker: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  basketItem: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2 },
  basketItemActive: { backgroundColor: colors.green, borderColor: colors.green },
  basketItemText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  basketItemTextActive: { color: colors.bg },
  basketRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  matrixRow: { flexDirection: "row", alignItems: "center" },
  matrixLabelCell: { width: 112, paddingVertical: 8, paddingRight: 8 },
  matrixLabelText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  matrixCell: { width: 60, alignItems: "center", justifyContent: "center", paddingVertical: 8 },
  matrixHeaderText: { color: colors.muted, fontSize: 10, fontWeight: "800", textAlign: "center" },
});
