import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import * as db from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { TRPCError } from "@trpc/server";
import { importNfceFromUrl } from "./nfceFetch";

// Campo de texto opcional vindo do formulário: string vazia vira `undefined`
// (não sobrescreve o valor salvo), string preenchida é mantida como está.
const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

const nullableText = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .optional()
    .transform((value) =>
      value === null ? null : value && value.length > 0 ? value : undefined,
    );

const storesRouter = router({
  list: protectedProcedure.query(({ ctx }) => db.listStores(ctx.user.id)),
  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(160),
        address: optionalText(255),
      }),
    )
    .mutation(({ ctx, input }) =>
      db.createStore(ctx.user.id, {
        name: input.name,
        address: input.address ?? null,
      }),
    ),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().min(1).max(160).optional(),
        address: optionalText(255),
      }),
    )
    .mutation(({ ctx, input }) => {
      const { id, ...rest } = input;
      return db.updateStore(ctx.user.id, id, rest);
    }),
});

// `barcode` é sempre string aqui (nunca z.number()) para preservar zeros à
// esquerda como "0123456789012".
const productsRouter = router({
  list: protectedProcedure.query(({ ctx }) => db.listProducts(ctx.user.id)),

  getById: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(({ ctx, input }) => db.getProductById(ctx.user.id, input.id)),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(160),
        brand: optionalText(120),
        category: optionalText(80),
        packageSize: optionalText(60),
        unit: optionalText(30),
        barcode: optionalText(64),
        imageUri: nullableText(2048),
        notes: nullableText(2000),
      }),
    )
    .mutation(({ ctx, input }) =>
      db.createProduct(ctx.user.id, {
        name: input.name,
        brand: input.brand ?? null,
        category: input.category ?? null,
        packageSize: input.packageSize ?? null,
        unit: input.unit ?? null,
        barcode: input.barcode ?? null,
        imageUri: input.imageUri ?? null,
        notes: input.notes ?? null,
      }),
    ),

  update: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().min(1).max(160).optional(),
        brand: nullableText(120),
        category: nullableText(80),
        packageSize: nullableText(60),
        unit: nullableText(30),
        barcode: nullableText(64),
        imageUri: nullableText(2048),
        notes: nullableText(2000),
      }),
    )
    .mutation(({ ctx, input }) => {
      const { id, ...rest } = input;
      return db.updateProduct(ctx.user.id, id, rest);
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(({ ctx, input }) => db.deleteProduct(ctx.user.id, input.id)),
});

const purchaseItemInput = z.object({
  productId: z.number(),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
});

const purchasesRouter = router({
  list: protectedProcedure.query(({ ctx }) => db.listPurchases(ctx.user.id)),

  getById: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(({ ctx, input }) => db.getPurchaseById(ctx.user.id, input.id)),

  items: protectedProcedure
    .input(z.object({ purchaseId: z.number() }))
    .query(({ ctx, input }) => db.listPurchaseItems(ctx.user.id, input.purchaseId)),

  productPriceHistory: protectedProcedure
    .input(z.object({ productId: z.number() }))
    .query(({ ctx, input }) =>
      db.listProductPriceHistory(ctx.user.id, input.productId),
    ),

  // Compra com múltiplos itens de uma vez: mercado + data uma vez só,
  // várias linhas de produto. O total é sempre recalculado no servidor.
  create: protectedProcedure
    .input(
      z.object({
        storeId: z.number(),
        date: z.coerce.date(),
        notes: optionalText(2000),
        items: z.array(purchaseItemInput).min(1),
      }),
    )
    .mutation(({ ctx, input }) =>
      db.createPurchaseWithItems(
        ctx.user.id,
        {
          storeId: input.storeId,
          date: input.date,
          notes: input.notes ?? null,
        },
        input.items,
      ),
    ),

  // Substitui mercado, data e todos os itens da compra.
  update: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        storeId: z.number(),
        date: z.coerce.date(),
        notes: optionalText(2000),
        items: z.array(purchaseItemInput).min(1),
      }),
    )
    .mutation(({ ctx, input }) =>
      db.updatePurchaseWithItems(
        ctx.user.id,
        input.id,
        {
          storeId: input.storeId,
          date: input.date,
          notes: input.notes ?? null,
        },
        input.items,
      ),
    ),

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(({ ctx, input }) => db.deletePurchase(ctx.user.id, input.id)),
});

// Limite simples por usuário (memória do processo): evita uso abusivo da busca na SEFAZ.
const NFCE_WINDOW_MS = 10 * 60 * 1000;
const NFCE_MAX_PER_WINDOW = 20;
const nfceCalls = new Map<number, number[]>();

function checkNfceRateLimit(userId: number) {
  const now = Date.now();
  const recent = (nfceCalls.get(userId) ?? []).filter((at) => now - at < NFCE_WINDOW_MS);
  if (recent.length >= NFCE_MAX_PER_WINDOW) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Muitas leituras de nota em pouco tempo. Aguarde alguns minutos.",
    });
  }
  recent.push(now);
  nfceCalls.set(userId, recent);
}

const nfceRouter = router({
  /** Busca a página da NFC-e (link do QR Code) na SEFAZ e devolve os itens já estruturados. */
  importFromUrl: protectedProcedure
    .input(z.object({ url: z.string().min(10).max(2048) }))
    .mutation(async ({ ctx, input }) => {
      checkNfceRateLimit(ctx.user.id);
      return importNfceFromUrl(input.url);
    }),
});

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),

    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);

      ctx.res.clearCookie(COOKIE_NAME, {
        ...cookieOptions,
        maxAge: -1,
      });

      return {
        success: true,
      } as const;
    }),
  }),

  stores: storesRouter,
  products: productsRouter,
  purchases: purchasesRouter,
  nfce: nfceRouter,
});

export type AppRouter = typeof appRouter;