import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, Pressable } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import Svg, { Circle, G, Line, Path, Polyline, Text as SvgText } from "react-native-svg";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { formatDateBR } from "../lib/dates";
import { formatCurrency } from "../components/purchase/types";
import { ProductImage } from "../components/product/ProductImage";
import { getAveragePrice, getHighestPrice, getLastPrice, getLowestPrice, getPriceVariation } from "@/lib/prices";
import { getDataRepository, type ProductRecord, type StoreRecord } from "../data/repository";
import { Alert } from "../lib/alert";

type Props = { productId: number };

type LoadState = "loading" | "ready" | "not-found" | "error";

type PriceRecord = { unitPrice: number; date: string; storeName: string };

/**
 * Detalhe de um produto real (Fase 5): nome, foto, marca, código de barras,
 * preço atual/menor/maior/médio e histórico — tudo calculado a partir das
 * compras reais em `repository.ts` (ver lib/prices.ts). Nenhum valor
 * fictício: sem histórico, cada estatística mostra "—" em vez de inventar
 * um número.
 */
export function ProductDetailScreen({ productId }: Props) {
  const router = useRouter();
  const [state, setState] = useState<LoadState>("loading");
  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [records, setRecords] = useState<PriceRecord[]>([]);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const repo = await getDataRepository();
      const [products, purchases, stores] = await Promise.all([repo.listProducts(), repo.listPurchases(), repo.listStores()]);
      const found = products.find((candidate) => candidate.id === productId);
      if (!found) {
        setState("not-found");
        return;
      }
      const storeById = new Map<number, StoreRecord>(stores.map((store) => [store.id, store]));
      const productRecords: PriceRecord[] = purchases
        .flatMap((purchase) =>
          purchase.items
            .filter((item) => item.productId === productId)
            .map((item) => ({ unitPrice: item.unitPrice, date: purchase.date, storeName: storeById.get(purchase.storeId)?.name ?? "Mercado" })),
        )
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      setProduct(found);
      setRecords(productRecords);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [productId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleDelete = () => {
    Alert.alert("Excluir produto", "Deseja excluir este produto do seu catálogo?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: async () => {
          if (deleting) return;
          setDeleting(true);
          try {
            const repo = await getDataRepository();
            await repo.deleteProduct(productId);
            router.back();
          } catch (error) {
            setDeleting(false);
            Alert.alert("Não foi possível excluir", error instanceof Error ? error.message : "Tente novamente em instantes.");
          }
        },
      },
    ]);
  };

  if (state === "loading") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  if (state === "not-found" || state === "error" || !product) {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Voltar">
            <MaterialCommunityIcons name="arrow-left" size={23} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Produto</Text>
          <View style={{ width: 23 }} />
        </View>
        <View style={styles.center}>
          <MaterialCommunityIcons name={state === "error" ? "alert-circle-outline" : "package-variant-remove"} size={34} color={state === "error" ? colors.red : colors.muted} />
          <Text style={styles.emptyTitle}>{state === "error" ? "Não foi possível carregar" : "Produto não encontrado"}</Text>
          {state === "error" ? (
            <Pressable onPress={() => void load()} style={styles.retryButton}>
              <Text style={styles.retryText}>Tentar de novo</Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  const current = getLastPrice(records);
  const lowest = getLowestPrice(records);
  const highest = getHighestPrice(records);
  const average = getAveragePrice(records);
  const variation = getPriceVariation(records);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Voltar">
          <MaterialCommunityIcons name="arrow-left" size={23} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{product.name}</Text>
        <Pressable onPress={() => router.push({ pathname: "/produto/[id]/editar", params: { id: String(productId) } })} hitSlop={10} accessibilityLabel="Editar produto">
          <MaterialCommunityIcons name="pencil-outline" size={21} color={colors.green} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.profileRow}>
          <ProductImage uri={product.imageUri} category={product.category} size={64} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
            {product.brand ? <Text style={styles.subtle}>{product.brand}</Text> : null}
            {product.barcode ? (
              <View style={styles.barcodeRow}>
                <MaterialCommunityIcons name="barcode" size={14} color={colors.muted} />
                <Text style={styles.subtle}>{product.barcode}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.statGrid}>
          <StatCard label="Preço atual" value={current !== undefined ? formatCurrency(current) : "—"} icon="cash" />
          <StatCard label="Menor preço" value={lowest !== undefined ? formatCurrency(lowest) : "—"} icon="trending-down" tint={colors.green} />
          <StatCard label="Maior preço" value={highest !== undefined ? formatCurrency(highest) : "—"} icon="trending-up" tint={colors.red} />
          <StatCard label="Preço médio" value={average !== undefined ? formatCurrency(average) : "—"} icon="chart-line" />
        </View>

        {variation !== null ? (
          <View style={styles.variationRow}>
            <MaterialCommunityIcons name={variation > 0 ? "arrow-up" : variation < 0 ? "arrow-down" : "minus"} size={16} color={variation > 0 ? colors.red : colors.green} />
            <Text style={[styles.variationText, { color: variation > 0 ? colors.red : colors.green }]}>
              {variation > 0 ? "+" : ""}{variation.toFixed(1)}% frente ao registro anterior
            </Text>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Histórico de preços</Text>
        {records.length === 0 ? (
          <View style={styles.emptyHistory}>
            <MaterialCommunityIcons name="history" size={26} color={colors.muted} />
            <Text style={styles.emptyText}>Ainda não há compras registradas deste produto.</Text>
          </View>
        ) : (
          <>
            {records.length > 1 ? <PriceHistoryChart records={records} /> : null}
            {[...records].reverse().map((record, index) => (
              <View key={`${record.date}-${index}`} style={styles.historyRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyStore} numberOfLines={1}>{record.storeName}</Text>
                  <Text style={styles.historyDate}>{formatDateBR(new Date(record.date))}</Text>
                </View>
                <Text style={styles.historyPrice}>{formatCurrency(record.unitPrice)}</Text>
              </View>
            ))}
          </>
        )}

        <Pressable onPress={handleDelete} disabled={deleting} style={styles.deleteButton}>
          {deleting ? (
            <ActivityIndicator color={colors.error} />
          ) : (
            <>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color={colors.error} />
              <Text style={styles.deleteText}>Excluir produto</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({ label, value, icon, tint }: { label: string; value: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; tint?: string }) {
  return (
    <View style={styles.statCard}>
      <MaterialCommunityIcons name={icon} size={16} color={tint ?? colors.muted} />
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

/** Gráfico simples de linha com o histórico real de preço — usando apenas dados reais do repositório. */
function PriceHistoryChart({ records }: { records: PriceRecord[] }) {
  const width = 310;
  const height = 144;
  const left = 40;
  const right = 8;
  const top = 12;
  const bottom = 28;
  const values = records.map((record) => record.unitPrice);
  const labels = records.map((record) => formatDateBR(new Date(record.date)));
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = Math.max((rawMax - rawMin) * 0.18, rawMax * 0.06, 0.5);
  const min = Math.max(0, rawMin - padding);
  const max = rawMax + padding;
  const span = Math.max(max - min, 0.01);
  const points = values.map((value, index) => ({
    x: left + (index * (width - left - right)) / Math.max(values.length - 1, 1),
    y: top + ((max - value) * (height - top - bottom)) / span,
  }));
  const polyline = points.map((point) => `${point.x},${point.y}`).join(" ");
  const areaPath = points.length ? `M ${points[0].x} ${height - bottom} ${points.map((point) => `L ${point.x} ${point.y}`).join(" ")} L ${points[points.length - 1].x} ${height - bottom} Z` : "";
  const gridValues = [0, 1, 2, 3].map((step) => min + (span * step) / 3);
  const labelStep = Math.max(1, Math.ceil(labels.length / 5));

  return (
    <View style={styles.chartCard}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {gridValues.map((value, index) => {
          const y = top + ((max - value) * (height - top - bottom)) / span;
          return (
            <G key={index}>
              <Line x1={left} y1={y} x2={width - right} y2={y} stroke={colors.line} strokeWidth="1" />
              <SvgText x="0" y={y + 4} fill={colors.muted} fontSize="9">R$ {value.toFixed(0)}</SvgText>
            </G>
          );
        })}
        <Path d={areaPath} fill={`${colors.green}20`} />
        <Polyline points={polyline} fill="none" stroke={colors.green} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((point, index) => (
          <Circle key={index} cx={point.x} cy={point.y} r="3.5" fill={colors.green} stroke={colors.bg} strokeWidth="1.5" />
        ))}
        {labels.map((label, index) => {
          if (index % labelStep !== 0 && index !== labels.length - 1) return null;
          const x = left + (index * (width - left - right)) / Math.max(values.length - 1, 1);
          return (
            <SvgText key={`${label}-${index}`} x={x} y={height - 7} fill={colors.muted} fontSize="9" textAnchor="middle">
              {label.slice(0, 5)}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18 },
  headerTitle: { flex: 1, textAlign: "center", marginHorizontal: 8, color: colors.text, fontSize: 15, fontWeight: "800" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 30 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 4 },
  retryButton: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.surface2 },
  retryText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  content: { paddingHorizontal: 18, paddingBottom: 40, paddingTop: 8 },
  profileRow: { flexDirection: "row", gap: 14, alignItems: "center", marginBottom: 18 },
  name: { color: colors.text, fontSize: 18, fontWeight: "800" },
  subtle: { color: colors.muted, fontSize: 12, marginTop: 3 },
  barcodeRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 6 },
  statCard: { flexBasis: "47%", flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, padding: 12, gap: 4 },
  statLabel: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  statValue: { color: colors.text, fontSize: 16, fontWeight: "800" },
  variationRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  variationText: { fontSize: 12, fontWeight: "700" },
  sectionTitle: { color: colors.text, fontSize: 14, fontWeight: "800", marginTop: 22, marginBottom: 10 },
  emptyHistory: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 24 },
  emptyText: { color: colors.muted, fontSize: 12, textAlign: "center" },
  chartCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, padding: 10, marginBottom: 12 },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.line },
  historyStore: { color: colors.text, fontSize: 13, fontWeight: "700" },
  historyDate: { color: colors.muted, fontSize: 11, marginTop: 2 },
  historyPrice: { color: colors.text, fontSize: 14, fontWeight: "800" },
  deleteButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: `${colors.error}45`, backgroundColor: "#321B1A", marginTop: 24 },
  deleteText: { color: colors.error, fontSize: 14, fontWeight: "800" },
});
