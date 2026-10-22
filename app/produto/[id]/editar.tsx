import { useLocalSearchParams } from "expo-router";
import { ProductFormScreen } from "../../../src/screens/ProductFormScreen";

export default function EditProductRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const productId = Number(params.id);
  return <ProductFormScreen mode="edit" productId={productId} />;
}
