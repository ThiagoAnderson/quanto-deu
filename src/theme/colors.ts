/**
 * Paleta de cores do "Quanto Deu?".
 *
 * Este é o ÚNICO lugar onde valores de cor devem ser definidos.
 * Tudo aqui deriva de theme.config.js (fonte oficial, usada também por
 * lib/_core/theme.ts para as telas com suporte a claro/escuro).
 *
 * O app usa sempre o tema escuro como identidade visual — por isso este
 * arquivo expõe uma paleta "achatada" (sem light/dark) para as telas que
 * não precisam alternar tema: autenticação e tabs.
 */
import themeConfig from "@/theme.config";

const T = themeConfig.themeColors;

export const colors = {
  // --- nomes usados nas telas de autenticação e navegação ---
  // (login.tsx, cadastro.tsx, auth/reset-password.tsx, AuthButton.tsx, (tabs)/_layout.tsx, index.tsx)
  background: T.background.dark,
  surface: T.surface.dark,
  border: T.border.dark,
  text: T.foreground.dark,
  textMuted: T.muted.dark,
  neon: T.primary.dark,
  error: T.error.dark,
  warning: T.warning.dark,

  // --- aliases legados mantidos para compatibilidade com componentes internos ---
  bg: T.background.dark,
  surface2: T.surface2.dark,
  surface3: T.surface3.dark,
  line: T.border.dark,
  green: T.primary.dark,
  greenDark: T.primaryDark.dark,
  muted: T.muted.dark,
  red: T.error.dark,
  blue: T.info.dark,
  amber: T.warning.dark,
} as const;

export type AppColors = typeof colors;
