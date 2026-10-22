import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthButton } from "../../src/components/AuthButton";
import { AuthField } from "../../src/components/AuthField";
import { exchangeAuthCode, updatePassword } from "../../src/services/auth";
import { supabase } from "../../src/services/supabase";
import { colors } from "../../src/theme/colors";

type LinkState = "checking" | "ready" | "invalid";

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const router = useRouter();
  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const processLink = async () => {
      if (params.error || params.error_description) throw new Error(params.error_description ?? params.error ?? "Link expirado.");
      if (params.code) {
        const { error: exchangeError } = await exchangeAuthCode(params.code);
        if (exchangeError) throw exchangeError;
      } else {
        const current = supabase ? await supabase.auth.getSession() : null;
        if (!current?.data.session) throw new Error("O link está incompleto ou expirou. Solicite um novo e-mail de recuperação.");
      }
      if (active) setLinkState("ready");
    };
    void processLink().catch(caught => {
      if (active) { setLinkState("invalid"); setError(caught instanceof Error ? caught.message : "Não foi possível validar o link."); }
    });
    return () => { active = false; };
  }, [params.code, params.error, params.error_description]);

  const submit = async () => {
    setError(""); setMessage("");
    if (password.length < 6) { setError("A senha deve ter pelo menos 6 caracteres."); return; }
    if (password !== confirmation) { setError("As senhas não coincidem."); return; }
    setSaving(true);
    try {
      const { error: updateError } = await updatePassword(password);
      if (updateError) throw updateError;
      setMessage("Senha atualizada. Redirecionando para o app...");
      setTimeout(() => router.replace("/(tabs)"), 900);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível atualizar sua senha.");
    } finally { setSaving(false); }
  };

  return <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.replace("/login")} style={styles.back} accessibilityLabel="Voltar"><MaterialCommunityIcons name="arrow-left" size={21} color={colors.text} /></Pressable>
        <View style={styles.mark}><MaterialCommunityIcons name="lock-reset" size={28} color={colors.neon} /></View>
        <Text style={styles.title}>Criar nova senha</Text>
        <Text style={styles.subtitle}>{linkState === "checking" ? "Validando o link de segurança..." : "Escolha uma senha com pelo menos 6 caracteres."}</Text>
        {linkState === "checking" ? <ActivityIndicator color={colors.neon} style={{ marginTop: 24 }} /> : null}
        {linkState === "invalid" ? <Feedback text={error} error /> : null}
        {linkState === "ready" ? <>
          <View style={styles.form}>
            <AuthField label="Nova senha" icon="lock-outline" placeholder="Mínimo de 6 caracteres" value={password} onChangeText={setPassword} password autoCapitalize="none" textContentType="newPassword" autoComplete="new-password" />
            <AuthField label="Confirmar nova senha" icon="shield-check-outline" placeholder="Digite novamente" value={confirmation} onChangeText={setConfirmation} password autoCapitalize="none" textContentType="newPassword" autoComplete="new-password" returnKeyType="done" onSubmitEditing={() => { void submit(); }} />
          </View>
          {error ? <Feedback text={error} error /> : null}{message ? <Feedback text={message} /> : null}
          <View style={{ marginTop: 19 }}><AuthButton label="Salvar nova senha" icon="check" loading={saving} onPress={() => { void submit(); }} /></View>
        </> : null}
        {linkState === "invalid" ? <AuthButton label="Solicitar outro link" icon="email-outline" onPress={() => router.replace("/login")} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function Feedback({ text, error = false }: { text: string; error?: boolean }) {
  return <View style={[styles.feedback, error && styles.feedbackError]}><MaterialCommunityIcons name={error ? "alert-circle-outline" : "check-circle-outline"} size={18} color={error ? colors.error : colors.neon} /><Text style={[styles.feedbackText, error && styles.errorText]}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, flex: { flex: 1 }, content: { flexGrow: 1, width: "100%", maxWidth: 500, alignSelf: "center", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 28 },
  back: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", marginBottom: 24 },
  mark: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenDark, borderWidth: 1, borderColor: `${colors.neon}35`, marginBottom: 18 },
  title: { color: colors.text, fontSize: 25, lineHeight: 32, fontWeight: "800", letterSpacing: -0.6 }, subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 21, marginTop: 7, marginBottom: 25 }, form: { gap: 16 },
  feedback: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 11, marginTop: 15, borderRadius: 11, backgroundColor: colors.greenDark }, feedbackError: { backgroundColor: "#321B1A" }, feedbackText: { flex: 1, color: "#C7EBD5", fontSize: 12, lineHeight: 18 }, errorText: { color: "#FFC0BD" },
});
