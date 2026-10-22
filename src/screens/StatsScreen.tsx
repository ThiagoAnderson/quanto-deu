import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { formatCurrency } from "../components/purchase/types";
import {
  calculateAverageProductPrice,
  calculateAveragePurchase,
  calculateMonthlySpending,
  calculatePotentialSavings,
  countDistinctStores,
  findBiggestPriceMovers,
  getLastPrice,
  getLowestPrice,
  getPriceVariation,
  type ProductVariation,
} from "@/lib/prices";
import { getDataRepository, type ProductRecord, type PurchaseRecord, type StoreRecord } from "../data/repository";

type LoadState = "loading" | "ready" | "error";

const EMPTY_STAT = "Ainda não há dados suficientes para calcular esta estatística.";

export function StatsScreen() {
  const router = useRouter();
  const [state, setState] = useState<LoadState>("loading");
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);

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

  const monthlySpending = useMemo(() => calculateMonthlySpending(purchases), [purchases]);
  const currentMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }, []);
  const currentMonthEntry = monthlySpending.find((entry) => entry.month === currentMonthKey);
  const averagePurchase = useMemo(() => calculateAveragePurchase(purchases), [purchases]);
  const storesUsed = useMemo(() => countDistinctStores(purchases), [purchases]);

  const itemPriceRecords = useMemo(
    () => purchases.flatMap((purchase) => purchase.items.map((item) => ({ unitPrice: item.unitPrice, date: purchase.date }))),
    [purchases],
  );
  const averageItemPrice = useMemo(() => calculateAverageProductPrice(itemPriceRecords), [itemPriceRecords]);

  const perProductRecords = useMemo(() => {
    const byProduct = new Map<number, { unitPrice: number; date: string | Date }[]>();
    for (const purchase of purchases) {
      for (const item of purchase.items) {
        const bucket = byProduct.get(item.productId) ?? [];
        bucket.push({ unitPrice: item.unitPrice, date: purchase.date });
        byProduct.set(item.productId, bucket);
      }
    }
    return byProduct;
  }, [purchases]);

  const productNameById = useMemo(() => new Map(products.map((product) => [product.id, product.name])), [products]);

  const movers = useMemo(() => {
    const entries: ProductVariation[] = [];
    for (const [productId, records] of perProductRecords.entries()) {
      const variationPercent = getPriceVariation(records);
      if (variationPercent !== null) entries.push({ productId, name: productNameById.get(productId) ?? "Produto", variationPercent });
    }
    return findBiggestPriceMovers(entries);
  }, [perProductRecords, productNameById]);

  const potentialSavings = useMemo(() => {
    const inputs = [...perProductRecords.entries()]
      .map(([productId, records]) => {
        const paidPrice = getLastPrice(records);
        const lowestKnownPrice = getLowestPrice(records);
        if (paidPrice === undefined || lowestKnownPrice === undefined) return null;
        return { productId, paidPrice, lowestKnownPrice };
      })
      .filter((entry): entry is { productId: number; paidPrice: number; lowestKnownPrice: number } => entry !== null);
    return calculatePotentialSavings(inputs);
  }, [perProductRecords]);

  const maxMonthly = Math.max(...monthlySpending.map((entry) => entry.total), 1);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Voltar">
          <MaterialCommunityIcons name="arrow-left" size={21} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Estatísticas</Text>
        <View style={{ width: 34 }} />
      </View>

      {state === "loading" ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.green} />
        </View>
      ) : state === "error" ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="alert-circle-outline" size={30} color={colors.red} />
          <Text style={styles.emptyTitle}>Não foi possível carregar</Text>
          <Pressable onPress={() => void load()} style={styles.retryButton}>
            <Text style={styles.retryText}>Tentar de novo</Text>
          </Pressable>
        </View>
      ) : purchases.length === 0 ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="chart-box-outline" size={30} color={colors.muted} />
          <Text style={styles.emptyTitle}>{EMPTY_STAT}</Text>
          <Text style={styles.emptyText}>Registre algumas compras para ver suas estatísticas aqui.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>Gasto mensal</Text>
          <View style={styles.card}>
            {monthlySpending.length === 0 ? (
              <Text style={styles.emptyCardText}>{EMPTY_STAT}</Text>
            ) : (
              <View style={styles.barRow}>
                {monthlySpending.slice(-6).map((entry) => (
                  <View key={entry.month} style={styles.barColumn}>
                    <Text style={styles.barValue}>{Math.round(entry.total)}</Text>
                    <View style={[styles.bar, { height: Math.max((entry.total / maxMonthly) * 90, 6) }]} />
                    <Text style={styles.barLabel}>{entry.label}</Text>
                  </View>
                ))}
              </View>
            )}
            <Text style={styles.smallMuted}>Total deste mês: {currentMonthEntry ? formatCurrency(currentMonthEntry.total) : "Sem compras neste mês"}</Text>
          </View>

          <View style={styles.statGrid}>
            <StatBlock icon="cart-outline" label="Número de compras" value={String(purchases.length)} />
            <StatBlock icon="receipt-text-outline" label="Média por compra" value={averagePurchase !== undefined ? formatCurrency(averagePurchase) : undefined} />
            <StatBlock icon="tag-outline" label="Preço médio por item" value={averageItemPrice !== undefined ? formatCurrency(averageItemPrice) : undefined} />
            <StatBlock icon="storefront-outline" label="Supermercados utilizados" value={storesUsed > 0 ? String(storesUsed) : undefined} />
            <StatBlock
              icon="trending-up"
              label="Produto com maior variação"
              value={movers.biggestIncrease ? movers.biggestIncrease.name : undefined}
              detail={movers.biggestIncrease ? `+${movers.biggestIncrease.variationPercent.toFixed(0)}%` : undefined}
              color={colors.red}
            />
            <StatBlock
              icon="trending-down"
              label="Produto com menor variação"
              value={movers.biggestDecrease ? movers.biggestDecrease.name : undefined}
              detail={movers.biggestDecrease ? `${movers.biggestDecrease.variationPercent.toFixed(0)}%` : undefined}
              color={colors.green}
            />
          </View>

          <Text style={styles.sectionTitle}>Economia potencial</Text>
          <View style={styles.savingsCard}>
            <View style={styles.savingsIcon}>
              <MaterialCommunityIcons name="piggy-bank-outline" size={22} color={colors.green} />
            </View>
            <View style={{ flex: 1 }}>
              {potentialSavings.totalSavings > 0 ? (
                <>
                  <Text style={styles.savingsValue}>{formatCurrency(potentialSavings.totalSavings)}</Text>
                  <Text style={styles.smallMuted}>
                    Comparando o preço pago mais recente de cada produto com o menor preço já registrado para ele.
                  </Text>
                </>
              ) : (
                <Text style={styles.emptyCardText}>{EMPTY_STAT}</Text>
              )}
            </View>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function StatBlock({
  icon,
  label,
  value,
  detail,
  color,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value?: string;
  detail?: string;
  color?: string;
}) {
  return (
    <View style={styles.statBlock}>
      <MaterialCommunityIcons name={icon} size={18} color={color ?? colors.green} />
      <Text style={styles.statLabel}>{label}</Text>
      {value ? (
        <>
          <Text style={styles.statValue} numberOfLines={1}>
            {value}
          </Text>
          {detail ? <Text style={styles.smallMuted}>{detail}</Text> : null}
        </>
      ) : (
        <Text style={styles.statEmpty}>{EMPTY_STAT}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18 },
  backButton: { width: 34, height: 34, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 16, fontWeight: "800" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 34 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: "800", textAlign: "center" },
  emptyText: { color: colors.muted, fontSize: 12, textAlign: "center" },
  retryButton: { marginTop: 4, paddingHorizontal: 16, height: 40, borderRadius: 12, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  retryText: { color: colors.green, fontSize: 12, fontWeight: "700" },
  content: { paddingHorizontal: 18, paddingBottom: 40 },
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 18, marginBottom: 8 },
  card: { borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, padding: 14 },
  emptyCardText: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  barRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 130, paddingHorizontal: 4 },
  barColumn: { alignItems: "center", flex: 1, gap: 6, justifyContent: "flex-end" },
  bar: { width: 18, borderRadius: 6, backgroundColor: colors.green },
  barValue: { color: colors.muted, fontSize: 8 },
  barLabel: { color: colors.muted, fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
  smallMuted: { color: colors.muted, fontSize: 11, marginTop: 8 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 },
  statBlock: { width: "47%", borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, padding: 13, gap: 5, minHeight: 92 },
  statLabel: { color: colors.muted, fontSize: 10, fontWeight: "600" },
  statValue: { color: colors.text, fontSize: 13, fontWeight: "800", marginTop: 2 },
  statEmpty: { color: colors.muted, fontSize: 9.5, marginTop: 4, lineHeight: 13 },
  savingsCard: { flexDirection: "row", alignItems: "center", gap: 13, padding: 16, borderRadius: 18, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, marginBottom: 10 },
  savingsIcon: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenDark },
  savingsValue: { color: colors.green, fontSize: 20, fontWeight: "900", marginBottom: 4 },
});
