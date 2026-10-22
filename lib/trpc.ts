import { createTRPCReact } from "@trpc/react-query";
import { createTRPCClient as createTRPCVanillaClient, httpBatchLink, type TRPCLink } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "@/server/routers";
import { getApiBaseUrl } from "@/constants/oauth";
import * as Auth from "@/lib/_core/auth";
import { supabase } from "@/src/services/supabase";

/** Configuração de link compartilhada entre o client React (hooks) e o client vanilla (fora de componentes). */
function createHttpLink(): TRPCLink<AppRouter> {
  return httpBatchLink<AppRouter>({
    url: `${getApiBaseUrl()}/api/trpc`,
    // tRPC v11: transformer MUST be inside httpBatchLink, not at root
    transformer: superjson,
    async headers() {
      // Contas do app usam Supabase Auth. Enviamos o access token para o
      // backend, que o valida e vincula ao usuário MySQL. Mantemos o token
      // OAuth legado como fallback para o template original.
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          return { Authorization: `Bearer ${data.session.access_token}` };
        }
      }
      const token = await Auth.getSessionToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
    // Custom fetch to include credentials for cookie-based auth
    fetch(url, options) {
      return fetch(url, {
        ...options,
        credentials: "include",
      });
    },
  });
}

/**
 * tRPC React client for type-safe API calls.
 *
 * IMPORTANT (tRPC v11): The `transformer` must be inside `httpBatchLink`,
 * NOT at the root createClient level. This ensures client and server
 * use the same serialization format (superjson).
 */
export const trpc = createTRPCReact<AppRouter>();

/**
 * Creates the tRPC client with proper configuration.
 * Call this once in your app's root layout.
 */
export function createTRPCClient() {
  return trpc.createClient({
    links: [createHttpLink()],
  });
}

/**
 * Client tRPC "vanilla" (fora de componentes React), usado pela camada de
 * dados em src/data/repository.ts para chamar o backend sem passar por hooks.
 * Mesma configuração de auth/URL do client React acima.
 */
export function createVanillaTRPCClient() {
  return createTRPCVanillaClient<AppRouter>({
    links: [createHttpLink()],
  });
}
