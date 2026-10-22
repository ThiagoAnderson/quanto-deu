import { and, desc, eq, inArray } from "drizzle-orm";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import {
  InsertProduct,
  InsertPurchase,
  InsertStore,
  InsertUser,
  Product,
  Purchase,
  PurchaseItem,
  Store,
  products,
  purchaseItems,
  purchases,
  stores,
  users,
} from "../drizzle/schema.pg";

import { calculatePurchaseTotal } from "../lib/prices";
import { ENV } from "./_core/env";

let _client: ReturnType<typeof postgres> | null = null;
let _db: ReturnType<typeof drizzle> | null = null;

// Cria a conexão com o PostgreSQL apenas quando for necessária.
export async function getDb() {
  if (!_db && ENV.databaseUrl) {
    try {
      // `prepare: false` é exigido pelo pooler em modo "transaction" do
      // Supabase/pgbouncer (porta 6543) e é inofensivo em Postgres comum.
      // SSL é ligado em produção, onde os provedores gerenciados exigem.
      _client = postgres(ENV.databaseUrl, {
        prepare: false,
        max: ENV.isProduction ? 10 : 3,
        ssl: ENV.databaseSsl ? "require" : undefined,
      });
      _db = drizzle(_client);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _client = null;
      _db = null;
    }
  }

  return _db;
}

// Users
export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();

  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    throw new Error("Banco de dados indisponível.");
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };

    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];

      if (value === undefined) return;

      const normalized = value ?? null;

      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }

    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db
      .insert(users)
      .values(values)
      .onConflictDoUpdate({
        target: users.openId,
        set: updateSet,
      });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();

  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// Stores
export async function listStores(userId: number): Promise<Store[]> {
  const db = await getDb();

  if (!db) return [];

  return db
    .select()
    .from(stores)
    .where(eq(stores.userId, userId))
    .orderBy(stores.name);
}

export async function createStore(
  userId: number,
  data: Pick<InsertStore, "name" | "address">,
): Promise<Store | undefined> {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Não foi possível criar o mercado: banco de dados indisponível.",
    );
  }

  const [created] = await db
    .insert(stores)
    .values({
      ...data,
      userId,
    })
    .returning();

  return created;
}

export async function updateStore(
  userId: number,
  storeId: number,
  data: Partial<Pick<InsertStore, "name" | "address">>,
): Promise<Store | undefined> {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Não foi possível atualizar o mercado: banco de dados indisponível.",
    );
  }

  await db
    .update(stores)
    .set(data)
    .where(and(eq(stores.id, storeId), eq(stores.userId, userId)));

  const [updated] = await db
    .select()
    .from(stores)
    .where(
      and(
        eq(stores.id, storeId),
        eq(stores.userId, userId),
      ),
    )
    .limit(1);

  return updated;
}

// Products
type NewProductInput = Omit<
  InsertProduct,
  "id" | "userId" | "createdAt" | "updatedAt"
>;

export async function listProducts(userId: number): Promise<Product[]> {
  const db = await getDb();

  if (!db) return [];

  return db
    .select()
    .from(products)
    .where(eq(products.userId, userId))
    .orderBy(products.name);
}

async function assertBarcodeIsFree(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  userId: number,
  barcode: string | null | undefined,
  ignoreProductId?: number,
) {
  if (!barcode) return;

  const existing = await db
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        eq(products.userId, userId),
        eq(products.barcode, barcode),
      ),
    )
    .limit(1);

  if (
    existing.length > 0 &&
    existing[0].id !== ignoreProductId
  ) {
    throw new Error(
      "Já existe um produto com esse código de barras.",
    );
  }
}

export async function createProduct(
  userId: number,
  data: NewProductInput,
): Promise<Product | undefined> {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Não foi possível criar o produto: banco de dados indisponível.",
    );
  }

  await assertBarcodeIsFree(db, userId, data.barcode);

  const [created] = await db
    .insert(products)
    .values({
      ...data,
      userId,
    })
    .returning();

  return created;
}

export async function updateProduct(
  userId: number,
  productId: number,
  data: Partial<NewProductInput>,
): Promise<void> {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Não foi possível atualizar o produto: banco de dados indisponível.",
    );
  }

  if (data.barcode !== undefined) {
    await assertBarcodeIsFree(
      db,
      userId,
      data.barcode,
      productId,
    );
  }

  await db
    .update(products)
    .set(data)
    .where(
      and(
        eq(products.id, productId),
        eq(products.userId, userId),
      ),
    );
}

export async function getProductById(
  userId: number,
  productId: number,
): Promise<Product | undefined> {
  const db = await getDb();

  if (!db) return undefined;

  const [product] = await db
    .select()
    .from(products)
    .where(
      and(
        eq(products.id, productId),
        eq(products.userId, userId),
      ),
    )
    .limit(1);

  return product;
}

export async function deleteProduct(
  userId: number,
  productId: number,
): Promise<void> {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Não foi possível excluir o produto: banco de dados indisponível.",
    );
  }

  await db
    .delete(products)
    .where(
      and(
        eq(products.id, productId),
        eq(products.userId, userId),
      ),
    );
}

// Purchases + items
export type PurchaseItemInput = {
  productId: number;
  quantity: number;
  unitPrice: number;
};

async function assertPurchaseReferencesBelongToUser(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  userId: number,
  storeId: number,
  items: PurchaseItemInput[],
) {
  const [store] = await db
    .select({ id: stores.id })
    .from(stores)
    .where(
      and(
        eq(stores.id, storeId),
        eq(stores.userId, userId),
      ),
    )
    .limit(1);

  if (!store) {
    throw new Error(
      "Mercado inválido ou não pertence ao usuário.",
    );
  }

  const productIds = [
    ...new Set(items.map((item) => item.productId)),
  ];

  const ownedProducts = await db
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        eq(products.userId, userId),
        inArray(products.id, productIds),
      ),
    );

  if (ownedProducts.length !== productIds.length) {
    throw new Error(
      "Um ou mais produtos são inválidos ou não pertencem ao usuário.",
    );
  }
}

export async function createPurchaseWithItems(
  userId: number,
  data: Pick<InsertPurchase, "storeId" | "date" | "notes">,
  items: PurchaseItemInput[],
): Promise<Purchase | undefined> {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Não foi possível criar a compra: banco de dados indisponível.",
    );
  }

  if (items.length === 0) {
    throw new Error(
      "Uma compra precisa ter pelo menos um item.",
    );
  }

  await assertPurchaseReferencesBelongToUser(
    db,
    userId,
    data.storeId,
    items,
  );

  const total = calculatePurchaseTotal(
    items.map((item) => ({
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
  );

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(purchases)
      .values({
        userId,
        storeId: data.storeId,
        date: data.date,
        notes: data.notes ?? null,
        total: total.toFixed(2),
      })
      .returning();

    const purchaseId = created.id;

    await tx.insert(purchaseItems).values(
      items.map((item) => ({
        purchaseId,
        productId: item.productId,
        quantity: item.quantity.toString(),
        unitPrice: item.unitPrice.toFixed(2),
        total: (item.quantity * item.unitPrice).toFixed(2),
      })),
    );

    return created;
  });
}

export async function listPurchases(
  userId: number,
): Promise<Purchase[]> {
  const db = await getDb();

  if (!db) return [];

  return db
    .select()
    .from(purchases)
    .where(eq(purchases.userId, userId))
    .orderBy(desc(purchases.date));
}

export async function getPurchaseById(
  userId: number,
  purchaseId: number,
): Promise<Purchase | undefined> {
  const db = await getDb();

  if (!db) return undefined;

  const [purchase] = await db
    .select()
    .from(purchases)
    .where(
      and(
        eq(purchases.id, purchaseId),
        eq(purchases.userId, userId),
      ),
    )
    .limit(1);

  return purchase;
}

export async function updatePurchaseWithItems(
  userId: number,
  purchaseId: number,
  data: Pick<InsertPurchase, "storeId" | "date" | "notes">,
  items: PurchaseItemInput[],
): Promise<Purchase | undefined> {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Não foi possível atualizar a compra: banco de dados indisponível.",
    );
  }

  if (items.length === 0) {
    throw new Error(
      "Uma compra precisa ter pelo menos um item.",
    );
  }

  await assertPurchaseReferencesBelongToUser(
    db,
    userId,
    data.storeId,
    items,
  );

  const total = calculatePurchaseTotal(
    items.map((item) => ({
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
  );

  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ id: purchases.id })
      .from(purchases)
      .where(
        and(
          eq(purchases.id, purchaseId),
          eq(purchases.userId, userId),
        ),
      )
      .limit(1);

    if (!owned) return undefined;

    await tx
      .update(purchases)
      .set({
        storeId: data.storeId,
        date: data.date,
        notes: data.notes ?? null,
        total: total.toFixed(2),
      })
      .where(
        and(
          eq(purchases.id, purchaseId),
          eq(purchases.userId, userId),
        ),
      );

    await tx
      .delete(purchaseItems)
      .where(eq(purchaseItems.purchaseId, purchaseId));

    await tx.insert(purchaseItems).values(
      items.map((item) => ({
        purchaseId,
        productId: item.productId,
        quantity: item.quantity.toString(),
        unitPrice: item.unitPrice.toFixed(2),
        total: (item.quantity * item.unitPrice).toFixed(2),
      })),
    );

    const [updated] = await tx
      .select()
      .from(purchases)
      .where(eq(purchases.id, purchaseId))
      .limit(1);

    return updated;
  });
}

export async function listPurchaseItems(
  userId: number,
  purchaseId: number,
): Promise<PurchaseItem[]> {
  const db = await getDb();

  if (!db) return [];

  const [owned] = await db
    .select({ id: purchases.id })
    .from(purchases)
    .where(
      and(
        eq(purchases.id, purchaseId),
        eq(purchases.userId, userId),
      ),
    )
    .limit(1);

  if (!owned) return [];

  return db
    .select()
    .from(purchaseItems)
    .where(eq(purchaseItems.purchaseId, purchaseId));
}

export async function listProductPriceHistory(
  userId: number,
  productId: number,
): Promise<{ unitPrice: number; date: Date }[]> {
  const db = await getDb();

  if (!db) return [];

  const rows = await db
    .select({
      unitPrice: purchaseItems.unitPrice,
      date: purchases.date,
    })
    .from(purchaseItems)
    .innerJoin(
      purchases,
      eq(purchaseItems.purchaseId, purchases.id),
    )
    .where(
      and(
        eq(purchases.userId, userId),
        eq(purchaseItems.productId, productId),
      ),
    );

  return rows.map((row) => ({
    unitPrice: Number(row.unitPrice),
    date: row.date,
  }));
}

export async function deletePurchase(
  userId: number,
  purchaseId: number,
): Promise<void> {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Não foi possível excluir a compra: banco de dados indisponível.",
    );
  }

  await db
    .delete(purchases)
    .where(
      and(
        eq(purchases.id, purchaseId),
        eq(purchases.userId, userId),
      ),
    );
}