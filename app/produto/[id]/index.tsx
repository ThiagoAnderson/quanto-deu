import { useLocalSearchParams } from "expo-router";
import { ProductDetailScreen } from "../../../src/screens/ProductDetailScreen";

export default function ProductDetailRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  return <ProductDetailScreen productId={Number(params.id)} />;
}
