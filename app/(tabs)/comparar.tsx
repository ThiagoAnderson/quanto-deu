import { useLocalSearchParams } from "expo-router";
import { CompareScreen } from "../../src/screens/CompareScreen";

export default function CompareRoute() {
  const params = useLocalSearchParams<{ productId?: string }>();
  // O productId pode vir de uma tela ainda no modelo antigo (ids em texto);
  // só usamos como pré-seleção quando for um id numérico real.
  const parsed = params.productId != null ? Number(params.productId) : NaN;
  return <CompareScreen initialProductId={Number.isFinite(parsed) ? parsed : undefined} />;
}
