import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthButton } from "../src/components/AuthButton";
import { AuthField } from "../src/components/AuthField";
import { signInWithEmail, sendPasswordReset } from "../src/services/auth";
import { isSupabaseConfigured } from "../src/services/supabase";
import { useSession } from "../src/hooks/useSession";
import { setDemoSession } from "../src/services/demo-session";
import { validateLoginCredentials } from "../src/services/auth-validation";
import { colors } from "../src/theme/colors";

export default function LoginScreen() {
  const router = useRouter();
  const { startDemo } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async () => {
    setError(""); setMessage("");
    const validationError = validateLoginCredentials(email, password);
    if (validationError) { setError(validationError); return; }
    if (!isSupabaseConfigured) { setError("Login indisponível: configure a conexão com o Supabase ou use o modo demonstração."); return; }
    setLoading(true);
    try {
      const { error: authError } = await signInWithEmail(email.trim(), password);
      if (authError) throw authError;
      router.replace("/(tabs)");
    } catch (caught) {
      setError(friendlyError(caught, "Não foi possível entrar. Confira seus dados e tente novamente."));
    } finally { setLoading(false); }
  };

  const resetPassword = async () => {
    setError(""); setMessage("");
    if (!email.trim()) { setError("Informe seu e-mail para receber o link de recuperação."); return; }
    if (!isSupabaseConfigured) { setError("Recuperação de senha estará disponível após configurar o Supabase."); return; }
    setLoading(true);
    try {
      const { error: resetError } = await sendPasswordReset(email.trim());
      if (resetError) throw resetError;
      setMessage("Se o endereço estiver cadastrado, o Supabase enviará um link para redefinir a senha.");
    } catch (caught) {
      setError(friendlyError(caught, "Não foi possível solicitar a recuperação de senha."));
    } finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button" accessibilityLabel="Voltar">
            <MaterialCommunityIcons name="arrow-left" size={21} color={colors.text} />
          </Pressable>
          <View style={styles.mark}><MaterialCommunityIcons name="cart-check" size={28} color={colors.neon} /></View>
          <Text style={styles.title}>Bem-vindo de volta</Text>
          <Text style={styles.subtitle}>Entre para continuar acompanhando seus preços.</Text>
          {!isSupabaseConfigured ? <View style={styles.demoInfo}><MaterialCommunityIcons name="information-outline" size={17} color={colors.neon} /><Text style={styles.demoInfoText}>A conexão Supabase precisa ser configurada para autenticar contas. O modo demonstração continua disponível.</Text></View> : null}
          <View style={styles.form}>
            <AuthField label="E-mail" icon="email-outline" placeholder="voce@exemplo.com" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
            <AuthField label="Senha" icon="lock-outline" placeholder="Sua senha" value={password} onChangeText={setPassword} password autoCapitalize="none" autoComplete="password" textContentType="password" returnKeyType="done" onSubmitEditing={() => { void submit(); }} />
          </View>
          <Pressable onPress={() => { void resetPassword(); }} style={styles.reset} disabled={loading}><Text style={styles.link}>Esqueci minha senha</Text></Pressable>
          {error ? <Feedback text={error} error /> : null}
          {message ? <Feedback text={message} /> : null}
          <AuthButton label="Entrar" icon="arrow-right" loading={loading} onPress={() => { void submit(); }} />
          <View style={styles.footer}><Text style={styles.footerText}>Ainda não tem uma conta? </Text><Pressable onPress={() => router.push("/cadastro")}><Text style={styles.link}>Cadastre-se</Text></Pressable></View>
          <Pressable onPress={() => { void setDemoSession(true).then(startDemo).then(() => router.replace("/(tabs)")); }} style={styles.demoButton}><MaterialCommunityIcons name="play-circle-outline" size={18} color={colors.neon} /><Text style={styles.demoButtonText}>Continuar sem conta</Text></Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Feedback({ text, error = false }: { text: string; error?: boolean }) {
  return <View style={[styles.feedback, error && styles.feedbackError]}><MaterialCommunityIcons name={error ? "alert-circle-outline" : "check-circle-outline"} size={18} color={error ? colors.error : colors.neon} /><Text style={[styles.feedbackText, error && styles.errorText]}>{text}</Text></View>;
}

function friendlyError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  if (/invalid login credentials/i.test(message)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(message)) return "Confirme seu e-mail antes de entrar.";
  if (/network|fetch/i.test(message)) return "Não foi possível conectar. Verifique sua internet e tente novamente.";
  return message || fallback;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, flex: { flex: 1 }, content: { flexGrow: 1, width: "100%", maxWidth: 500, alignSelf: "center", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 28 },
  back: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", marginBottom: 24 },
  mark: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenDark, borderWidth: 1, borderColor: `${colors.neon}35`, marginBottom: 18 },
  title: { color: colors.text, fontSize: 27, lineHeight: 34, fontWeight: "800", letterSpacing: -0.7 }, subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 21, marginTop: 7, marginBottom: 25 },
  demoInfo: { flexDirection: "row", alignItems: "flex-start", gap: 9, padding: 12, marginBottom: 18, borderRadius: 12, backgroundColor: colors.greenDark, borderWidth: 1, borderColor: colors.border }, demoInfoText: { flex: 1, color: "#C7D7CE", fontSize: 12, lineHeight: 18 },
  form: { gap: 17 }, reset: { alignSelf: "flex-end", paddingVertical: 14, marginBottom: 3 }, link: { color: colors.neon, fontSize: 13, fontWeight: "700" },
  feedback: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 11, marginBottom: 14, borderRadius: 11, backgroundColor: colors.greenDark }, feedbackError: { backgroundColor: "#321B1A" }, feedbackText: { flex: 1, color: "#C7EBD5", fontSize: 12, lineHeight: 18 }, errorText: { color: "#FFC0BD" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 22 }, footerText: { color: colors.textMuted, fontSize: 13 }, demoButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16, marginTop: 10 }, demoButtonText: { color: colors.neon, fontSize: 13, fontWeight: "700" },
});
