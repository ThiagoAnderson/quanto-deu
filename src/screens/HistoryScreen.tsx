import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { formatDateBR } from "../lib/dates";
import { formatCurrency } from "../components/purchase/types";
import { getLastPrice, getLowestPrice } from "@/lib/prices";
import { getDataRepository, type ProductRecord, type PurchaseRecord, type StoreRecord } from "../data/repository";

type Tab = "Compras" | "Produtos";
type LoadState = "loading" | "ready" | "error";

type PurchaseRow = { purchase: PurchaseRecord; storeName: string };
type ProductRow = { product: ProductRecord; current?: number; lowest?: number };

/**
 * Histórico real (Fase 5): abas Compras/Produtos, tudo lido de
 * `repository.ts` e preços reais derivados das compras.
 * Cada compra abre `PurchaseDetailScreen`; cada produto abre
 * `ProductDetailScreen`.
 */
export function HistoryScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("Compras");
  const [state, setState] = useState<LoadState>("loading");
  const [purchaseRows, setPurchaseRows] = useState<PurchaseRow[]>([]);
  const [productRows, setProductRows] = useState<ProductRow[]>([]);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const repo = await getDataRepository();
      const [purchases, products, stores] = await Promise.all([repo.listPurchases(), repo.listProducts(), repo.listStores()]);
      const storeById = new Map<number, StoreRecord>(stores.map((store) => [store.id, store]));

      const sortedPurchases = [...purchases].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setPurchaseRows(sortedPurchases.map((purchase) => ({ purchase, storeName: storeById.get(purchase.storeId)?.name ?? "Mercado" })));

      setProductRows(
        products.map((product) => {
          const records = purchases.flatMap((purchase) => purchase.items.filter((item) => item.productId === product.id).map((item) => ({ unitPrice: item.unitPrice, date: purchase.date })));
          return { product, current: getLastPrice(records), lowest: getLowestPrice(records) };
        }),
      );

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

  const totalRegistros = useMemo(() => (tab === "Compras" ? purchaseRows.length : productRows.length), [tab, purchaseRows, productRows]);

  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
      <View style={styles.headerBlock}>
        <Text style={styles.title}>Histórico</Text>
        <Text style={styles.subtitle}>Suas compras e produtos registrados</Text>

        <View style={styles.segment}>
          <Pressable
            onPress={() => setTab("Compras")}
            style={[styles.segmentButton, tab === "Compras" && styles.segmentActive]}
            accessibilityRole="tab"
            accessibilityLabel="Ver histórico de compras"
            accessibilityState={{ selected: tab === "Compras" }}
          >
            <Text style={[styles.segmentText, tab === "Compras" && styles.segmentTextActive]}>Compras</Text>
          </Pressable>
          <Pressable
            onPress={() => setTab("Produtos")}
            style={[styles.segmentButton, tab === "Produtos" && styles.segmentActive]}
            accessibilityRole="tab"
            accessibilityLabel="Ver histórico de produtos"
            accessibilityState={{ selected: tab === "Produtos" }}
          >
            <Text style={[styles.segmentText, tab === "Produtos" && styles.segmentTextActive]}>Produtos</Text>
          </Pressable>
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.sectionTitle}>{tab === "Compras" ? "Compras anteriores" : "Produtos registrados"}</Text>
          <Text style={styles.metaCount}>{totalRegistros} registros</Text>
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
          <Pressable onPress={() => void load()} style={styles.retryButton} accessibilityRole="button" accessibilityLabel="Tentar carregar o histórico novamente">
            <Text style={styles.retryText}>Tentar de novo</Text>
          </Pressable>
        </View>
      ) : tab === "Compras" ? (
        <FlatList
          data={purchaseRows}
          keyExtractor={(row) => String(row.purchase.id)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<EmptyState icon="cart-off" title="Nenhuma compra ainda" detail="Registre sua primeira compra no botão +." />}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push({ pathname: "/compra/[id]", params: { id: String(item.purchase.id) } })}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              accessibilityRole="button"
              accessibilityLabel={`Compra em ${item.storeName}, ${formatDateBR(new Date(item.purchase.date))}, total ${formatCurrency(item.purchase.total)}`}
            >
              <View style={styles.rowIcon}>
                <MaterialCommunityIcons name="storefront-outline" size={20} color={colors.green} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{item.storeName}</Text>
                <Text style={styles.rowSubtitle}>{formatDateBR(new Date(item.purchase.date))}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.rowValue}>{formatCurrency(item.purchase.total)}</Text>
                <Text style={styles.rowSubtitle}>{item.purchase.items.length} {item.purchase.items.length === 1 ? "item" : "itens"}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={productRows}
          keyExtractor={(row) => String(row.product.id)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<EmptyState icon="package-variant" title="Nenhum produto ainda" detail="Produtos registrados em compras aparecem aqui." />}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push({ pathname: "/produto/[id]", params: { id: String(item.product.id) } })}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              accessibilityRole="button"
              accessibilityLabel={`Produto ${item.product.name}${item.current !== undefined ? `, preço atual ${formatCurrency(item.current)}` : ", sem histórico de preço"}`}
            >
              <View style={styles.rowIcon}>
                <MaterialCommunityIcons name="basket-outline" size={20} color={colors.green} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{item.product.name}</Text>
                <Text style={styles.rowSubtitle}>{item.lowest !== undefined ? `Menor: ${formatCurrency(item.lowest)}` : "Sem histórico de preço"}</Text>
              </View>
              <Text style={styles.rowValue}>{item.current !== undefined ? formatCurrency(item.current) : "—"}</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function EmptyState({ icon, title, detail }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; title: string; detail: string }) {
  return (
    <View style={styles.emptyState}>
      <MaterialCommunityIcons name={icon} size={32} color={colors.muted} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDetail}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  headerBlock: { paddingHorizontal: 18, paddingTop: 6 },
  title: { color: colors.text, fontSize: 20, fontWeight: "900" },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 3, marginBottom: 16 },
  segment: { flexDirection: "row", backgroundColor: colors.surface2, borderRadius: 13, padding: 4, gap: 4 },
  segmentButton: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  segmentActive: { backgroundColor: colors.green },
  segmentText: { color: colors.muted, fontSize: 13, fontWeight: "800" },
  segmentTextActive: { color: colors.bg },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18, marginBottom: 6 },
  sectionTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  metaCount: { color: colors.muted, fontSize: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 30 },
  listContent: { paddingHorizontal: 18, paddingBottom: 40, paddingTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowPressed: { opacity: 0.7 },
  rowIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.greenDark, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowSubtitle: { color: colors.muted, fontSize: 11, marginTop: 2 },
  rowValue: { color: colors.text, fontSize: 14, fontWeight: "800" },
  emptyState: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 60, paddingHorizontal: 30 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 4 },
  emptyDetail: { color: colors.muted, fontSize: 12, textAlign: "center" },
  retryButton: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.surface2 },
  retryText: { color: colors.text, fontSize: 13, fontWeight: "700" },
});
