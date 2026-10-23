import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { formatDateBR } from "../lib/dates";
import { formatCurrency } from "../components/purchase/types";
import { getDataRepository, type ProductRecord, type PurchaseRecord, type StoreRecord } from "../data/repository";
import { Alert } from "../lib/alert";

type Props = { purchaseId: number };

type LoadState = "loading" | "ready" | "not-found" | "error";

/**
 * Detalhe de uma compra real (Fase 5): mercado, data, todos os itens
 * (produto/quantidade/preço/subtotal) e total — tudo lido de
 * `repository.ts`, nada fictício. Permite editar (reabre a tela de
 * compra pré-preenchida) e excluir (com confirmação).
 */
export function PurchaseDetailScreen({ purchaseId }: Props) {
  const router = useRouter();
  const [state, setState] = useState<LoadState>("loading");
  const [purchase, setPurchase] = useState<PurchaseRecord | null>(null);
  const [store, setStore] = useState<StoreRecord | null>(null);
  const [productsById, setProductsById] = useState<Map<number, ProductRecord>>(new Map());
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const repo = await getDataRepository();
      const [purchases, stores, products] = await Promise.all([repo.listPurchases(), repo.listStores(), repo.listProducts()]);
      const found = purchases.find((candidate) => candidate.id === purchaseId);
      if (!found) {
        setState("not-found");
        return;
      }
      setPurchase(found);
      setStore(stores.find((candidate) => candidate.id === found.storeId) ?? null);
      setProductsById(new Map(products.map((product) => [product.id, product])));
      setState("ready");
    } catch {
      setState("error");
    }
  }, [purchaseId]);

  // Recarrega sempre que a tela ganha foco de novo (ex.: voltando de uma edição salva).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleDelete = () => {
    Alert.alert("Excluir compra", "Esta ação não pode ser desfeita. Deseja excluir esta compra e todos os seus itens?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: async () => {
          if (deleting) return;
          setDeleting(true);
          try {
            const repo = await getDataRepository();
            await repo.deletePurchase(purchaseId);
            router.back();
          } catch {
            setDeleting(false);
            Alert.alert("Não foi possível excluir", "Tente novamente em instantes.");
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Voltar">
          <MaterialCommunityIcons name="arrow-left" size={23} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Detalhes da compra</Text>
        {state === "ready" ? (
          <Pressable onPress={() => router.push({ pathname: "/compra/[id]/editar", params: { id: String(purchaseId) } })} hitSlop={10} accessibilityLabel="Editar compra">
            <MaterialCommunityIcons name="pencil-outline" size={21} color={colors.green} />
          </Pressable>
        ) : (
          <View style={{ width: 21 }} />
        )}
      </View>

      {state === "loading" ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.green} />
        </View>
      ) : state === "not-found" ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="cart-off" size={34} color={colors.muted} />
          <Text style={styles.emptyTitle}>Compra não encontrada</Text>
          <Text style={styles.emptyText}>Ela pode ter sido excluída.</Text>
        </View>
      ) : state === "error" ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="alert-circle-outline" size={34} color={colors.red} />
          <Text style={styles.emptyTitle}>Não foi possível carregar</Text>
          <Pressable onPress={() => void load()} style={styles.retryButton}>
            <Text style={styles.retryText}>Tentar de novo</Text>
          </Pressable>
        </View>
      ) : purchase ? (
        <FlatList
          data={purchase.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <View style={styles.storeIcon}>
                  <MaterialCommunityIcons name="storefront-outline" size={20} color={colors.green} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.storeName} numberOfLines={1}>{store?.name ?? "Mercado"}</Text>
                  <Text style={styles.dateText}>{formatDateBR(new Date(purchase.date))}</Text>
                </View>
              </View>
              <Text style={styles.itemsSectionTitle}>{purchase.items.length} {purchase.items.length === 1 ? "item" : "itens"}</Text>
            </View>
          }
          renderItem={({ item }) => {
            const product = productsById.get(item.productId);
            return (
              <View style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName} numberOfLines={1}>{product?.name ?? "Produto removido"}</Text>
                  <Text style={styles.itemMeta}>{item.quantity} × {formatCurrency(item.unitPrice)}</Text>
                </View>
                <Text style={styles.itemTotal}>{formatCurrency(item.total)}</Text>
              </View>
            );
          }}
          ListFooterComponent={
            <View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{formatCurrency(purchase.total)}</Text>
              </View>
              <Pressable onPress={handleDelete} disabled={deleting} style={styles.deleteButton}>
                {deleting ? (
                  <ActivityIndicator color={colors.error} />
                ) : (
                  <>
                    <MaterialCommunityIcons name="trash-can-outline" size={18} color={colors.error} />
                    <Text style={styles.deleteText}>Excluir compra</Text>
                  </>
                )}
              </Pressable>
            </View>
          }
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18 },
  headerTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 30 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 4 },
  emptyText: { color: colors.muted, fontSize: 12, textAlign: "center" },
  retryButton: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.surface2 },
  retryText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  content: { paddingHorizontal: 18, paddingBottom: 40 },
  summaryCard: { marginBottom: 10 },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  storeIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.greenDark, alignItems: "center", justifyContent: "center" },
  storeName: { color: colors.text, fontSize: 17, fontWeight: "800" },
  dateText: { color: colors.muted, fontSize: 12, marginTop: 2 },
  itemsSectionTitle: { color: colors.text, fontSize: 13, fontWeight: "800", marginBottom: 8 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  itemName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  itemMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  itemTotal: { color: colors.text, fontSize: 14, fontWeight: "800" },
  totalRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 16 },
  totalLabel: { color: colors.text, fontSize: 15, fontWeight: "800" },
  totalValue: { color: colors.green, fontSize: 19, fontWeight: "900" },
  deleteButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: `${colors.error}45`, backgroundColor: "#321B1A", marginTop: 6 },
  deleteText: { color: colors.error, fontSize: 14, fontWeight: "800" },
});
