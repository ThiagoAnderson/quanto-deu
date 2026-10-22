import { useLocalSearchParams } from "expo-router";
import { ProductFormScreen } from "../../src/screens/ProductFormScreen";

export default function NewProductRoute() {
  const params = useLocalSearchParams<{ barcode?: string }>();
  return <ProductFormScreen mode="create" initialBarcode={params.barcode} />;
}
