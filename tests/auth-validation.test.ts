import { describe, expect, it } from "vitest";
import { validateEmail, validateLoginCredentials, validateSignUpCredentials } from "../src/services/auth-validation";

describe("Supabase auth form validation", () => {
  it("accepts a trimmed email with a valid domain", () => {
    expect(validateEmail("  conta@example.com ")).toBe(true);
    expect(validateEmail("conta@sem-dominio")).toBe(false);
  });

  it("requires both fields and validates the login email", () => {
    expect(validateLoginCredentials("", "senha123")).toBe("Informe seu e-mail e senha.");
    expect(validateLoginCredentials("ruim", "senha123")).toBe("Informe um endereço de e-mail válido.");
    expect(validateLoginCredentials("conta@example.com", "senha123")).toBeNull();
  });

  it("checks required signup fields, password length, and confirmation", () => {
    const valid = { nome: "Ana", email: "ana@example.com", senha: "senha123", confirmar: "senha123" };
    expect(validateSignUpCredentials({ ...valid, nome: " " })).toBe("Preencha todos os campos.");
    expect(validateSignUpCredentials({ ...valid, senha: "123", confirmar: "123" })).toBe("A senha deve ter pelo menos 6 caracteres.");
    expect(validateSignUpCredentials({ ...valid, confirmar: "outra123" })).toBe("As senhas não coincidem.");
    expect(validateSignUpCredentials(valid)).toBeNull();
  });
});
