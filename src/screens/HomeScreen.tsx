import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { BarcodeScanner } from "../components/barcode/BarcodeScanner";
import { normalizeBarcode } from "../lib/barcode";
import { formatDateBR } from "../lib/dates";
import { formatCurrency } from "../components/purchase/types";
import { findGlobalPriceExtremes } from "@/lib/prices";
import { getDataRepository, type ProductRecord, type PurchaseRecord, type StoreRecord } from "../data/repository";
import { useSession } from "../hooks/useSession";

type LoadState = "loading" | "ready" | "error";

/**
 * Dashboard real (Fase 7): tudo aqui vem de `repository.ts` — nada de dados
 * de exemplo fixos. Sem nenhuma compra ainda, mostra estados vazios em vez
 * de inventar números.
 */
export function HomeScreen() {
  const router = useRouter();
  const { displayName } = useSession();
  const [state, setState] = useState<LoadState>("loading");
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const repository = await getDataRepository();
      const [purchaseList, storeList, productList] = await Promise.all([
        repository.listPurchases(),
        repository.listStores(),
        repository.listProducts(),
      ]);
      setPurchases(purchaseList);
      setStores(storeList);
      setProducts(productList);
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

  const storeById = useMemo(() => new Map(stores.map((store) => [store.id, store])), [stores]);
  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);

  const sortedPurchases = useMemo(
    () => [...purchases].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [purchases],
  );
  const lastPurchase = sortedPurchases[0];

  const handleHomeScan = useCallback(
    (code: string) => {
      setScannerOpen(false);
      const normalized = normalizeBarcode(code);
      const existing = products.find((product) => product.barcode && normalizeBarcode(product.barcode) === normalized);
      if (existing) {
        router.push({ pathname: "/produto/[id]", params: { id: String(existing.id) } });
        return;
      }
      router.push({ pathname: "/produto/novo", params: { barcode: normalized } });
    },
    [products, router],
  );

  const priceExtremes = useMemo(() => {
    const records = purchases.flatMap((purchase) =>
      purchase.items.map((item) => ({
        productId: item.productId,
        productName: productById.get(item.productId)?.name ?? "Produto",
        storeName: storeById.get(purchase.storeId)?.name ?? "Mercado",
        unitPrice: item.unitPrice,
        date: purchase.date,
      })),
    );
    return findGlobalPriceExtremes(records);
  }, [purchases, productById, storeById]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      {state === "loading" ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.green} />
        </View>
      ) : state === "error" ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="alert-circle-outline" size={30} color={colors.red} />
          <Text style={styles.emptyTitle}>Não foi possível carregar seus dados</Text>
          <Pressable onPress={() => void load()} style={styles.retryButton}>
            <Text style={styles.retryText}>Tentar de novo</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.greetingRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.greeting}>Olá, {displayName}!</Text>
              <Text style={styles.subtitle}>Vamos ver como foram seus preços hoje?</Text>
            </View>
            <Pressable style={styles.iconButton} onPress={() => router.push("/estatisticas")} accessibilityLabel="Estatísticas">
              <MaterialCommunityIcons name="chart-box-outline" size={20} color={colors.text} />
            </Pressable>
          </View>

          {lastPurchase ? (
            <Pressable style={styles.spendingCard} onPress={() => router.push(`/compra/${lastPurchase.id}`)}>
              <View style={styles.spendingIcon}>
                <MaterialCommunityIcons name="cart-outline" size={24} color={colors.green} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.smallMuted}>Gasto na última compra</Text>
                <Text style={styles.spendingValue}>{formatCurrency(lastPurchase.total)}</Text>
                <Text style={styles.smallMuted}>
                  {storeById.get(lastPurchase.storeId)?.name ?? "Mercado"} • {formatDateBR(new Date(lastPurchase.date))}
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
            </Pressable>
          ) : (
            <View style={styles.spendingCard}>
              <View style={styles.spendingIcon}>
                <MaterialCommunityIcons name="cart-plus" size={24} color={colors.green} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.spendingValue}>Nenhuma compra ainda</Text>
                <Text style={styles.smallMuted}>Registre sua primeira compra para começar a acompanhar os preços.</Text>
              </View>
            </View>
          )}

          <View style={styles.statRow}>
            <PriceStat label="Menor preço encontrado" icon="trending-down" color={colors.green} entry={priceExtremes.lowest} />
            <PriceStat label="Maior preço encontrado" icon="trending-up" color={colors.red} entry={priceExtremes.highest} />
          </View>

          <View style={styles.scanHero}>
            <View style={styles.scanHeroIcon}>
              <MaterialCommunityIcons name="barcode-scan" size={24} color={colors.background} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.scanHeroTitle}>Escanear produto</Text>
              <Text style={styles.scanHeroText}>Leia o código de barras para abrir um produto ou cadastrá-lo rapidamente.</Text>
            </View>
            <Pressable onPress={() => setScannerOpen(true)} style={styles.scanHeroButton} accessibilityRole="button" accessibilityLabel="Escanear produto pela câmera">
              <MaterialCommunityIcons name="camera-outline" size={18} color={colors.background} />
            </Pressable>
          </View>

          <View style={styles.shortcutRow}>
            <Pressable style={styles.shortcut} onPress={() => router.push("/novo-produto")}>
              <MaterialCommunityIcons name="plus-circle-outline" size={18} color={colors.green} />
              <Text style={styles.shortcutText}>Registrar compra</Text>
            </Pressable>
            <Pressable style={styles.shortcut} onPress={() => router.push("/(tabs)/comparar")}>
              <MaterialCommunityIcons name="chart-bar" size={18} color={colors.green} />
              <Text style={styles.shortcutText}>Comparar preços</Text>
            </Pressable>
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Compras recentes</Text>
            <Pressable onPress={() => router.push({ pathname: "/(tabs)/mais", params: { screen: "history" } })}>
              <Text style={styles.linkText}>Ver todas</Text>
            </Pressable>
          </View>

          {sortedPurchases.length === 0 ? (
            <View style={styles.emptyBlock}>
              <MaterialCommunityIcons name="receipt-text-outline" size={28} color={colors.muted} />
              <Text style={styles.emptyText}>Suas compras aparecerão aqui assim que você registrar a primeira.</Text>
            </View>
          ) : (
            sortedPurchases.slice(0, 4).map((purchase) => (
              <Pressable key={purchase.id} style={styles.purchaseRow} onPress={() => router.push(`/compra/${purchase.id}`)}>
                <View style={styles.storeIcon}>
                  <MaterialCommunityIcons name="storefront-outline" size={19} color={colors.green} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.purchaseName} numberOfLines={1}>
                    {storeById.get(purchase.storeId)?.name ?? "Mercado"}
                  </Text>
                  <Text style={styles.smallMuted}>{formatDateBR(new Date(purchase.date))}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.purchaseValue}>{formatCurrency(purchase.total)}</Text>
                  <Text style={styles.smallMuted}>{purchase.items.length} itens</Text>
                </View>
              </Pressable>
            ))
          )}

          <BarcodeScanner visible={scannerOpen} onClose={() => setScannerOpen(false)} onScanned={handleHomeScan} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function PriceStat({
  label,
  icon,
  color,
  entry,
}: {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  entry?: { productName: string; storeName: string; price: number };
}) {
  return (
    <View style={styles.statCard}>
      <View style={styles.statLabelLine}>
        <MaterialCommunityIcons name={icon} size={13} color={color} />
        <Text style={styles.smallMuted}>{label}</Text>
      </View>
      {entry ? (
        <>
          <Text style={styles.statValue}>{formatCurrency(entry.price)}</Text>
          <Text style={styles.statProduct} numberOfLines={1}>
            {entry.productName}
          </Text>
          <View style={[styles.storeBadge, { borderColor: `${color}35`, backgroundColor: `${color}13` }]}>
            <Text style={{ color, fontSize: 9, fontWeight: "700" }} numberOfLines={1}>
              {entry.storeName}
            </Text>
          </View>
        </>
      ) : (
        <Text style={styles.statEmpty}>Ainda não há dados suficientes para calcular esta estatística.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 30 },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 30 },
  greetingRow: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
  greeting: { color: colors.text, fontWeight: "800", fontSize: 22, letterSpacing: -0.4 },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 3 },
  iconButton: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line },
  spendingCard: { padding: 17, borderRadius: 19, backgroundColor: colors.surface2, borderColor: colors.line, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 13, marginBottom: 12 },
  spendingIcon: { width: 50, height: 50, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: colors.greenDark },
  spendingValue: { color: colors.text, fontSize: 21, fontWeight: "800", marginTop: 2 },
  smallMuted: { color: colors.muted, fontSize: 11 },
  statRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  statCard: { flex: 1, minWidth: 0, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, padding: 13, minHeight: 96 },
  statLabelLine: { flexDirection: "row", gap: 5, alignItems: "center" },
  statValue: { color: colors.text, fontSize: 17, fontWeight: "800", marginTop: 10 },
  statProduct: { color: colors.muted, fontSize: 11, marginTop: 3, marginBottom: 8 },
  statEmpty: { color: colors.muted, fontSize: 10, marginTop: 10, lineHeight: 14 },
  storeBadge: { alignSelf: "flex-start", maxWidth: "100%", borderWidth: 1, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 4 },
  scanHero: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 17, backgroundColor: colors.greenDark, borderWidth: 1, borderColor: colors.green, marginBottom: 12 },
  scanHeroIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.green, alignItems: "center", justifyContent: "center" },
  scanHeroTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  scanHeroText: { color: colors.muted, fontSize: 10.5, lineHeight: 15, marginTop: 3 },
  scanHeroButton: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.green, alignItems: "center", justifyContent: "center" },
  shortcutRow: { flexDirection: "row", gap: 10, marginBottom: 6 },
  shortcut: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, height: 44, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2 },
  shortcutText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, marginBottom: 8 },
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: "800" },
  linkText: { color: colors.green, fontSize: 11, fontWeight: "700" },
  emptyBlock: { alignItems: "center", gap: 8, paddingVertical: 30 },
  emptyText: { color: colors.muted, fontSize: 12, textAlign: "center", maxWidth: 260 },
  purchaseRow: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 13, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, marginBottom: 8 },
  storeIcon: { width: 39, height: 39, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.greenDark },
  purchaseName: { color: colors.text, fontSize: 13, fontWeight: "700" },
  purchaseValue: { color: colors.text, fontSize: 13, fontWeight: "800" },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: "800", textAlign: "center" },
  retryButton: { marginTop: 4, paddingHorizontal: 16, height: 40, borderRadius: 12, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  retryText: { color: colors.green, fontSize: 12, fontWeight: "700" },
});
