export type SignUpCredentials = { nome: string; email: string; senha: string; confirmar: string };

export function validateEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validateLoginCredentials(email: string, password: string) {
  if (!email.trim() || !password) return "Informe seu e-mail e senha.";
  if (!validateEmail(email)) return "Informe um endereço de e-mail válido.";
  return null;
}

export function validateSignUpCredentials({ nome, email, senha, confirmar }: SignUpCredentials) {
  if (!nome.trim() || !email.trim() || !senha || !confirmar) return "Preencha todos os campos.";
  if (!validateEmail(email)) return "Informe um endereço de e-mail válido.";
  if (senha.length < 6) return "A senha deve ter pelo menos 6 caracteres.";
  if (senha !== confirmar) return "As senhas não coincidem.";
  return null;
}
