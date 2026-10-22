import { useLocalSearchParams } from "expo-router";
import { NewPurchaseScreen } from "../../../src/screens/NewPurchaseScreen";

export default function EditPurchaseRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  return <NewPurchaseScreen purchaseId={Number(params.id)} />;
}
