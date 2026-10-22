import { useLocalSearchParams } from "expo-router";
import { PurchaseDetailScreen } from "../../../src/screens/PurchaseDetailScreen";

export default function PurchaseDetailRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  return <PurchaseDetailScreen purchaseId={Number(params.id)} />;
}
