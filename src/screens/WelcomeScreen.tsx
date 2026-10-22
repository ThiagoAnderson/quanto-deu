import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { useSession } from "../hooks/useSession";

export function WelcomeScreen() {
  const router = useRouter();
  const { startDemo, loading } = useSession();

  const enterDemo = async () => {
    await startDemo();
    router.replace("/(tabs)");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom", "left", "right"]}>
      <View style={styles.content}>
        <View style={styles.brand}>
          <Image source={require("../../assets/images/icon.png")} style={styles.logo} resizeMode="contain" />
          <Text style={styles.title}>Quanto <Text style={styles.titleAccent}>Deu?</Text></Text>
          <Text style={styles.subtitle}>Controle os preços, compare supermercados e <Text style={styles.accent}>economize de verdade.</Text></Text>
        </View>

        <View style={styles.actions}>
          <Pressable onPress={() => router.push("/cadastro")} style={({ pressed }) => [styles.primary, pressed && styles.pressed]} accessibilityRole="button">
            <Text style={styles.primaryText}>Começar</Text>
          </Pressable>
          <Pressable onPress={() => router.push("/login")} style={styles.secondary} accessibilityRole="button">
            <Text style={styles.secondaryText}>Já tem uma conta? <Text style={styles.accent}>Entrar</Text></Text>
          </Pressable>
          <Pressable onPress={() => void enterDemo()} disabled={loading} style={styles.demo} accessibilityRole="button">
            <Text style={styles.demoText}>{loading ? "Carregando..." : "Experimentar sem conta"}</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, justifyContent: "space-between", paddingHorizontal: 24, paddingVertical: 32 },
  brand: { alignItems: "center", justifyContent: "center", flex: 1 },
  logo: { width: 150, height: 150, marginBottom: 8 },
  title: { color: colors.text, fontSize: 44, fontWeight: "900", letterSpacing: -1.8 },
  titleAccent: { color: colors.neon },
  subtitle: { color: colors.textMuted, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 20, maxWidth: 330 },
  accent: { color: colors.neon, fontWeight: "800" },
  actions: { gap: 12 },
  primary: { minHeight: 54, borderRadius: 16, backgroundColor: colors.neon, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  primaryText: { color: colors.background, fontSize: 16, fontWeight: "900" },
  secondary: { minHeight: 42, alignItems: "center", justifyContent: "center" },
  secondaryText: { color: colors.textMuted, fontSize: 13 },
  demo: { minHeight: 40, alignItems: "center", justifyContent: "center" },
  demoText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
});
