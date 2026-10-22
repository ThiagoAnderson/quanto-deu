import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthButton } from "../../src/components/AuthButton";
import { exchangeAuthCode } from "../../src/services/auth";
import { supabase } from "../../src/services/supabase";
import { colors } from "../../src/theme/colors";

type LinkState = "checking" | "success" | "invalid";

/**
 * Rota para onde o Supabase redireciona o link de confirmação de cadastro
 * enviado por e-mail (getAuthRedirectUrl("auth/callback") em src/services/auth.ts).
 */
export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const router = useRouter();
  const [state, setState] = useState<LinkState>("checking");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const processLink = async () => {
      if (params.error || params.error_description) {
        throw new Error(params.error_description ?? params.error ?? "Link expirado.");
      }
      if (params.code) {
        const { error: exchangeError } = await exchangeAuthCode(params.code);
        if (exchangeError) throw exchangeError;
      } else {
        const current = supabase ? await supabase.auth.getSession() : null;
        if (!current?.data.session) throw new Error("O link está incompleto ou expirou.");
      }
      if (!active) return;
      setState("success");
      setTimeout(() => router.replace("/(tabs)"), 900);
    };
    void processLink().catch(caught => {
      if (!active) return;
      setState("invalid");
      setError(caught instanceof Error ? caught.message : "Não foi possível confirmar seu cadastro.");
    });
    return () => { active = false; };
  }, [params.code, params.error, params.error_description, router]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.content}>
        {state === "checking" ? (
          <>
            <ActivityIndicator color={colors.neon} size="large" />
            <Text style={styles.title}>Confirmando seu cadastro...</Text>
          </>
        ) : null}
        {state === "success" ? (
          <>
            <Text style={styles.title}>Conta confirmada!</Text>
            <Text style={styles.subtitle}>Redirecionando para o app...</Text>
          </>
        ) : null}
        {state === "invalid" ? (
          <>
            <Text style={[styles.title, { color: colors.error }]}>Não foi possível confirmar</Text>
            <Text style={styles.subtitle}>{error}</Text>
            <View style={{ marginTop: 20, width: "100%" }}>
              <AuthButton label="Voltar para o login" icon="arrow-left" onPress={() => router.replace("/login")} />
            </View>
          </>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 32 },
  title: { color: colors.text, fontSize: 19, fontWeight: "800", textAlign: "center", marginTop: 14 },
  subtitle: { color: colors.textMuted, fontSize: 14, textAlign: "center" },
});
