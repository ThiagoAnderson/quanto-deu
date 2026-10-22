import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { formatCurrency } from "../components/purchase/types";
import { getDataRepository, type ProductRecord, type PurchaseRecord, type StoreRecord } from "../data/repository";
import { getLastPrice } from "@/lib/prices";
import { ProductImage } from "../components/product/ProductImage";
import { BarcodeScanner } from "../components/barcode/BarcodeScanner";
import { normalizeBarcode } from "../lib/barcode";

export function ProductsScreen() {
  const router = useRouter();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Todos");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const repo = await getDataRepository();
      const [productList, purchaseList, storeList] = await Promise.all([repo.listProducts(), repo.listPurchases(), repo.listStores()]);
      setProducts(productList);
      setPurchases(purchaseList);
      setStores(storeList);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const categories = useMemo(() => ["Todos", ...Array.from(new Set(products.map((product) => product.category).filter((value): value is string => Boolean(value))))], [products]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    return products.filter((product) => {
      const matchesQuery = !normalized || `${product.name} ${product.brand ?? ""} ${product.barcode ?? ""}`.toLocaleLowerCase("pt-BR").includes(normalized);
      const matchesCategory = category === "Todos" || product.category === category;
      return matchesQuery && matchesCategory;
    });
  }, [products, query, category]);

  const handleScan = useCallback(
    (code: string) => {
      setScannerOpen(false);
      const normalized = normalizeBarcode(code);
      const existing = products.find((product) => product.barcode && normalizeBarcode(product.barcode) === normalized);
      if (existing) {
        router.push({ pathname: "/produto/[id]", params: { id: String(existing.id) } });
      } else {
        router.push({ pathname: "/produto/novo", params: { barcode: normalized } });
      }
    },
    [products, router],
  );

  const storeById = useMemo(() => new Map(stores.map((store) => [store.id, store.name])), [stores]);
  const priceByProduct = useMemo(() => {
    const map = new Map<number, { unitPrice: number; date: string | Date; storeName: string }[]>();
    for (const purchase of purchases) {
      const storeName = storeById.get(purchase.storeId) ?? "Mercado";
      for (const item of purchase.items) {
        const bucket = map.get(item.productId) ?? [];
        bucket.push({ unitPrice: item.unitPrice, date: purchase.date, storeName });
        map.set(item.productId, bucket);
      }
    }
    return map;
  }, [purchases, storeById]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Meus Produtos</Text>
        <View style={styles.headerActions}>
          <Pressable onPress={() => setScannerOpen(true)} style={styles.headerAction} accessibilityLabel="Escanear produto">
            <MaterialCommunityIcons name="barcode-scan" size={20} color={colors.green} />
          </Pressable>
          <Pressable onPress={() => router.push("/produto/novo")} style={styles.headerAction} accessibilityLabel="Novo produto">
            <MaterialCommunityIcons name="plus" size={22} color={colors.green} />
          </Pressable>
        </View>
      </View>
      <BarcodeScanner visible={scannerOpen} onClose={() => setScannerOpen(false)} onScanned={handleScan} />
      <View style={styles.search}><MaterialCommunityIcons name="magnify" size={19} color={colors.muted} /><TextInput value={query} onChangeText={setQuery} placeholder="Buscar produto ou código..." placeholderTextColor={colors.muted} style={styles.searchInput} /></View>
      <FlatList
        horizontal
        data={categories}
        keyExtractor={(item) => item}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryList}
        renderItem={({ item }) => <Pressable onPress={() => setCategory(item)} style={[styles.chip, category === item && styles.chipActive]}><Text style={[styles.chipText, category === item && styles.chipTextActive]}>{item}</Text></Pressable>}
      />
      {loading ? <View style={styles.center}><ActivityIndicator color={colors.green} /></View> : error ? <View style={styles.center}><Text style={styles.emptyTitle}>Não foi possível carregar os produtos.</Text><Pressable onPress={() => void load()} style={styles.retry}><Text style={styles.retryText}>Tentar novamente</Text></Pressable></View> : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<View style={styles.center}><MaterialCommunityIcons name="package-variant-closed" size={30} color={colors.muted} /><Text style={styles.emptyTitle}>Nenhum produto encontrado</Text><Text style={styles.emptyText}>Cadastre um produto ou ajuste a busca.</Text></View>}
          renderItem={({ item }) => {
            const records = priceByProduct.get(item.id) ?? [];
            const current = getLastPrice(records);
            const lastStore = records.length ? [...records].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]?.storeName : undefined;
            return <Pressable onPress={() => router.push({ pathname: "/produto/[id]", params: { id: String(item.id) } })} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <ProductImage uri={item.imageUri} category={item.category} size={52} />
              <View style={styles.rowBody}><Text style={styles.productName} numberOfLines={1}>{item.name}</Text><Text style={styles.meta}>{item.category ?? "Outros"}{item.barcode ? ` • ${item.barcode}` : ""}</Text>{lastStore ? <Text style={styles.meta} numberOfLines={1}>{lastStore}</Text> : null}</View>
              <View style={styles.priceBox}>{current !== undefined ? <Text style={styles.price}>{formatCurrency(current)}</Text> : <Text style={styles.unavailable}>Sem preço</Text>}<MaterialCommunityIcons name="chevron-right" size={19} color={colors.muted} /></View>
            </Pressable>;
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { minHeight: 58, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  headerAction: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 20, fontWeight: "900" },
  search: { marginHorizontal: 18, minHeight: 46, borderRadius: 13, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 13 },
  searchInput: { flex: 1, color: colors.text, fontSize: 13 },
  categoryList: { gap: 8, paddingHorizontal: 18, paddingVertical: 12 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2 },
  chipActive: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { color: colors.muted, fontSize: 11, fontWeight: "800" },
  chipTextActive: { color: colors.bg },
  list: { paddingHorizontal: 18, paddingBottom: 30, gap: 9 },
  row: { minHeight: 76, padding: 10, borderRadius: 16, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", gap: 11 },
  pressed: { opacity: 0.82 },
  rowBody: { flex: 1, minWidth: 0 },
  productName: { color: colors.text, fontSize: 13, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 10, marginTop: 3 },
  priceBox: { alignItems: "flex-end", gap: 3 },
  price: { color: colors.text, fontSize: 13, fontWeight: "900" },
  unavailable: { color: colors.muted, fontSize: 10, fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 30 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: "800", textAlign: "center" },
  emptyText: { color: colors.muted, fontSize: 11, textAlign: "center" },
  retry: { paddingHorizontal: 15, paddingVertical: 9, borderRadius: 11, backgroundColor: colors.surface2, marginTop: 6 },
  retryText: { color: colors.green, fontSize: 12, fontWeight: "800" },
});
