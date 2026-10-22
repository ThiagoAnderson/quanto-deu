import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/colors";
import { formatCurrency } from "./types";

export function PurchaseSummary({ itemCount, total }: { itemCount: number; total: number }) {
  return (
    <View style={styles.card}>
      <View>
        <Text style={styles.label}>Total ({itemCount} {itemCount === 1 ? "item" : "itens"})</Text>
      </View>
      <Text style={styles.total}>{formatCurrency(total)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 15, backgroundColor: colors.greenDark, borderWidth: 1, borderColor: `${colors.green}35`, paddingHorizontal: 16, paddingVertical: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { color: "#C7EBD5", fontSize: 12, fontWeight: "700" },
  total: { color: colors.green, fontSize: 21, fontWeight: "900" },
});
