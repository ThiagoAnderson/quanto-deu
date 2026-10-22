import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthButton } from "../src/components/AuthButton";
import { AuthField } from "../src/components/AuthField";
import { signUpWithEmail } from "../src/services/auth";
import { isSupabaseConfigured } from "../src/services/supabase";
import { useSession } from "../src/hooks/useSession";
import { setDemoSession } from "../src/services/demo-session";
import { validateSignUpCredentials } from "../src/services/auth-validation";
import { colors } from "../src/theme/colors";

export default function CadastroScreen() {
  const router = useRouter();
  const { startDemo } = useSession();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async () => {
    setError(""); setMessage("");
    const validationError = validateSignUpCredentials({ nome, email, senha, confirmar });
    if (validationError) { setError(validationError); return; }
    if (!isSupabaseConfigured) { setError("Cadastro indisponível: configure a conexão Supabase ou use o modo demonstração."); return; }
    setLoading(true);
    try {
      const { data, error: authError } = await signUpWithEmail(email.trim(), senha, nome.trim());
      if (authError) throw authError;
      if (data.session) router.replace("/(tabs)");
      else setMessage("Conta criada. Confirme seu e-mail pelo link enviado antes de entrar.");
    } catch (caught) {
      setError(friendlyError(caught));
    } finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button" accessibilityLabel="Voltar"><MaterialCommunityIcons name="arrow-left" size={21} color={colors.text} /></Pressable>
          <View style={styles.mark}><MaterialCommunityIcons name="cart-check" size={28} color={colors.neon} /></View>
          <Text style={styles.title}>Criar sua conta</Text>
          <Text style={styles.subtitle}>Guarde seus preços e acompanhe suas compras.</Text>
          <View style={styles.form}>
            <AuthField label="Seu nome" icon="account-outline" placeholder="Como podemos chamar você?" value={nome} onChangeText={setNome} autoComplete="name" textContentType="name" returnKeyType="next" />
            <AuthField label="E-mail" icon="email-outline" placeholder="voce@exemplo.com" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
            <AuthField label="Senha" icon="lock-outline" placeholder="Mínimo de 6 caracteres" value={senha} onChangeText={setSenha} password autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" returnKeyType="next" />
            <AuthField label="Confirmar senha" icon="shield-check-outline" placeholder="Digite a senha novamente" value={confirmar} onChangeText={setConfirmar} password autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" returnKeyType="done" onSubmitEditing={() => { void submit(); }} />
          </View>
          {error ? <Feedback text={error} error /> : null}
          {message ? <Feedback text={message} /> : null}
          <View style={{ marginTop: 19 }}><AuthButton label="Criar conta" icon="arrow-right" loading={loading} onPress={() => { void submit(); }} /></View>
          <View style={styles.footer}><Text style={styles.footerText}>Já tem uma conta? </Text><Pressable onPress={() => router.replace("/login")}><Text style={styles.link}>Entrar</Text></Pressable></View>
          <Pressable onPress={() => { void setDemoSession(true).then(startDemo).then(() => router.replace("/(tabs)")); }} style={styles.demoButton}><MaterialCommunityIcons name="play-circle-outline" size={18} color={colors.neon} /><Text style={styles.link}>Continuar sem conta</Text></Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Feedback({ text, error = false }: { text: string; error?: boolean }) {
  return <View style={[styles.feedback, error && styles.feedbackError]}><MaterialCommunityIcons name={error ? "alert-circle-outline" : "check-circle-outline"} size={18} color={error ? colors.error : colors.neon} /><Text style={[styles.feedbackText, error && styles.errorText]}>{text}</Text></View>;
}

function friendlyError(error: unknown) {
  const message = error instanceof Error ? error.message : "Não foi possível criar sua conta.";
  if (/already registered|already exists/i.test(message)) return "Este e-mail já tem uma conta. Entre ou recupere sua senha.";
  if (/password.*(weak|short)|at least/i.test(message)) return "A senha não atende aos requisitos do Supabase.";
  if (/network|fetch/i.test(message)) return "Não foi possível conectar. Verifique sua internet e tente novamente.";
  return message;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, flex: { flex: 1 }, content: { flexGrow: 1, width: "100%", maxWidth: 500, alignSelf: "center", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 28 },
  back: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", marginBottom: 19 },
  mark: { width: 52, height: 52, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenDark, borderWidth: 1, borderColor: `${colors.neon}35`, marginBottom: 14 },
  title: { color: colors.text, fontSize: 26, lineHeight: 33, fontWeight: "800", letterSpacing: -0.6 }, subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 20, marginTop: 6, marginBottom: 20 },
  form: { gap: 14 }, feedback: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 11, marginTop: 15, borderRadius: 11, backgroundColor: colors.greenDark }, feedbackError: { backgroundColor: "#321B1A" }, feedbackText: { flex: 1, color: "#C7EBD5", fontSize: 12, lineHeight: 18 }, errorText: { color: "#FFC0BD" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 22 }, footerText: { color: colors.textMuted, fontSize: 13 }, link: { color: colors.neon, fontSize: 13, fontWeight: "700" }, demoButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 15, marginTop: 5 },
});
