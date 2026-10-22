import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("Supabase Expo configuration contract", () => {
  it("reads the project URL and publishable key from the requested public Expo variables", () => {
    const source = readFileSync(resolve(process.cwd(), "src/services/supabase.ts"), "utf8");
    expect(source).toContain("process.env.EXPO_PUBLIC_SUPABASE_URL");
    expect(source).toContain("process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(source).toContain("persistSession: true");
    expect(source).toContain("detectSessionInUrl: false");
  });

  it("routes signup and password recovery email links to dedicated app routes", () => {
    const source = readFileSync(resolve(process.cwd(), "src/services/auth.ts"), "utf8");
    expect(source).toContain('getAuthRedirectUrl("auth/callback")');
    expect(source).toContain('getAuthRedirectUrl("auth/reset-password")');
    expect(source).toContain("exchangeCodeForSession(code)");
    expect(source).toContain("updateUser({ password })");
  });
});
