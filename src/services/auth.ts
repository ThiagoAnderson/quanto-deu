import * as Linking from "expo-linking";
import { supabase } from "./supabase";

export function getAuthConfigurationError() {
  return new Error("Configure EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY para habilitar a autenticação.");
}

export function getAuthRedirectUrl(path: "auth/callback" | "auth/reset-password") {
  return Linking.createURL(path);
}

export async function signInWithEmail(email: string, password: string) {
  if (!supabase) return { data: null, error: getAuthConfigurationError() };
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signUpWithEmail(email: string, password: string, nome: string) {
  if (!supabase) return { data: null, error: getAuthConfigurationError() };
  return supabase.auth.signUp({
    email,
    password,
    options: {
      data: { nome },
      emailRedirectTo: getAuthRedirectUrl("auth/callback"),
    },
  });
}

export async function sendPasswordReset(email: string) {
  if (!supabase) return { data: null, error: getAuthConfigurationError() };
  return supabase.auth.resetPasswordForEmail(email, {
    redirectTo: getAuthRedirectUrl("auth/reset-password"),
  });
}

export async function exchangeAuthCode(code: string) {
  if (!supabase) return { data: null, error: getAuthConfigurationError() };
  return supabase.auth.exchangeCodeForSession(code);
}

export async function updatePassword(password: string) {
  if (!supabase) return { data: null, error: getAuthConfigurationError() };
  return supabase.auth.updateUser({ password });
}

export async function signOut() {
  if (!supabase) return { error: null };
  return supabase.auth.signOut({ scope: "local" });
}
