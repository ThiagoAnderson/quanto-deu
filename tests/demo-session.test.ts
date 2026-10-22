import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("authentication configuration and demo fallback", () => {
  it("keeps demo access separate from Supabase configuration", () => {
    const source = readFileSync(resolve(process.cwd(), "src/services/demo-session.ts"), "utf8");
    expect(source).toContain("quanto-deu:demo-session:v1");
    expect(source).toContain("AsyncStorage.setItem");
    expect(source).toContain("AsyncStorage.removeItem");
  });

  it("does not store user passwords in the public profile table", () => {
    const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/001_profiles.sql"), "utf8");
    expect(sql).toContain("references auth.users(id)");
    expect(sql).toContain("enable row level security");
    expect(sql).not.toMatch(/senha_hash|password\s+(?:text|varchar)/i);
  });
});
