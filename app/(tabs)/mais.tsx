import { useLocalSearchParams } from "expo-router";
import { HistoryScreen } from "../../src/screens/HistoryScreen";
import { MoreScreen } from "../../src/screens/MoreScreen";

export default function MoreRoute() {
  const params = useLocalSearchParams<{ screen?: string }>();
  if (params.screen === "history") return <HistoryScreen />;
  return <MoreScreen />;
}
