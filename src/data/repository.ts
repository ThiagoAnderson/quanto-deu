import AsyncStorage from "@react-native-async-storage/async-storage";

import { calculateItemSubtotal, calculatePurchaseTotal } from "../../lib/prices";
import { createVanillaTRPCClient } from "../../lib/trpc";
import { getDemoSession } from "../services/demo-session";

/**
 * Camada de acesso a dados do "Quanto Deu?".
 *
 * As telas devem depender só da interface `DataRepository` abaixo — nunca de
 * AsyncStorage nem de tRPC diretamente. `getDataRepository()` decide, em um
 * único lugar, se os dados vêm do armazenamento local (modo demonstração)
 * ou do backend real; trocar de implementação não exige tocar nas telas.
 */

export type StoreRecord = {
  id: number;
  name: string;
  address?: string | null;
};

export type ProductRecord = {
  id: number;
  name: string;
  brand?: string | null;
  category?: string | null;
  packageSize?: string | null;
  unit?: string | null;
  barcode?: string | null;
  imageUri?: string | null;
  notes?: string | null;
};

export type PurchaseItemRecord = {
  id: number;
  productId: number;
  quantity: number;
  unitPrice: number;
  total: number;
};

export type PurchaseRecord = {
  id: number;
  storeId: number;
  /** ISO 8601 */
  date: string;
  total: number;
  notes?: string | null;
  items: PurchaseItemRecord[];
};

export type NewStoreInput = {
  name: string;
  address?: string;
};

export type NewProductInput = {
  name: string;
  brand?: string;
  category?: string;
  packageSize?: string;
  unit?: string;
  /** Sempre string — nunca number, para preservar zeros à esquerda. */
  barcode?: string | null;
  imageUri?: string | null;
  notes?: string | null;
};

export type NewPurchaseInput = {
  storeId: number;
  /** ISO 8601 */
  date: string;
  notes?: string;
  items: {
    productId: number;
    quantity: number;
    unitPrice: number;
  }[];
};

export interface DataRepository {
  listStores(): Promise<StoreRecord[]>;
  createStore(input: NewStoreInput): Promise<StoreRecord>;
  updateStore(
    id: number,
    input: Partial<NewStoreInput>,
  ): Promise<StoreRecord | undefined>;

  listProducts(): Promise<ProductRecord[]>;
  getProductById(id: number): Promise<ProductRecord | undefined>;
  createProduct(input: NewProductInput): Promise<ProductRecord>;
  updateProduct(
    id: number,
    input: Partial<NewProductInput>,
  ): Promise<void>;
  deleteProduct(id: number): Promise<void>;

  listPurchases(): Promise<PurchaseRecord[]>;
  getPurchaseById(id: number): Promise<PurchaseRecord | undefined>;
  createPurchase(input: NewPurchaseInput): Promise<PurchaseRecord>;

  /**
   * Substitui mercado, data e TODOS os itens da compra pelos enviados
   * (mais simples e seguro do que "diffar" item a item).
   */
  updatePurchase(
    id: number,
    input: NewPurchaseInput,
  ): Promise<PurchaseRecord>;

  deletePurchase(id: number): Promise<void>;
}

// ---------------------------------------------------------------------------
// Implementação local (modo demonstração) — AsyncStorage, formato v2.
// ---------------------------------------------------------------------------

const STORAGE_KEY = "quanto-deu:data:v2";

type LocalDb = {
  nextIds: {
    store: number;
    product: number;
    purchase: number;
    item: number;
  };
  stores: StoreRecord[];
  products: ProductRecord[];
  purchases: PurchaseRecord[];
};

/**
 * Dados de demonstração: um pequeno conjunto de mercados/produtos/compras
 * consistente entre si — todo "menor preço", "maior preço" etc. desse
 * catálogo é derivável das compras aqui, sem nenhum histórico inventado à
 * parte (ver lib/prices.ts).
 */
function seedLocalDb(): LocalDb {
  const stores: StoreRecord[] = [
    { id: 1, name: "Bom Preço", address: null },
    { id: 2, name: "Pague Menos", address: null },
    { id: 3, name: "Carrefour", address: null },
  ];

  const products: ProductRecord[] = [
    {
      id: 1,
      name: "Arroz (5 kg)",
      category: "Alimentos",
      unit: "pacote",
      brand: null,
      packageSize: "5 kg",
      barcode: null,
      imageUri: null,
      notes: null,
    },
    {
      id: 2,
      name: "Feijão (1 kg)",
      category: "Alimentos",
      unit: "pacote",
      brand: null,
      packageSize: "1 kg",
      barcode: null,
      imageUri: null,
      notes: null,
    },
    {
      id: 3,
      name: "Leite (1 L)",
      category: "Alimentos",
      unit: "unidade",
      brand: null,
      packageSize: "1 L",
      barcode: null,
      imageUri: null,
      notes: null,
    },
    {
      id: 4,
      name: "Tomate (kg)",
      category: "Alimentos",
      unit: "kg",
      brand: null,
      packageSize: null,
      barcode: null,
      imageUri: null,
      notes: null,
    },
    {
      id: 5,
      name: "Óleo de soja (900 ml)",
      category: "Alimentos",
      unit: "unidade",
      brand: null,
      packageSize: "900 ml",
      barcode: null,
      imageUri: null,
      notes: null,
    },
  ];

  const buildPurchase = (
    id: number,
    storeId: number,
    date: string,
    lines: {
      productId: number;
      quantity: number;
      unitPrice: number;
    }[],
    firstItemId: number,
  ): PurchaseRecord => {
    const items: PurchaseItemRecord[] = lines.map((line, index) => ({
      id: firstItemId + index,
      productId: line.productId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      total: calculateItemSubtotal(line),
    }));

    return {
      id,
      storeId,
      date,
      notes: null,
      items,
      total: calculatePurchaseTotal(items),
    };
  };

  const purchases: PurchaseRecord[] = [
    buildPurchase(
      1,
      3,
      "2025-09-12T12:00:00.000Z",
      [
        { productId: 1, quantity: 1, unitPrice: 24.9 },
        { productId: 3, quantity: 1, unitPrice: 4.79 },
      ],
      1,
    ),
    buildPurchase(
      2,
      2,
      "2025-09-17T12:00:00.000Z",
      [{ productId: 5, quantity: 1, unitPrice: 7.99 }],
      3,
    ),
    buildPurchase(
      3,
      1,
      "2025-09-21T12:00:00.000Z",
      [
        { productId: 1, quantity: 1, unitPrice: 22.9 },
        { productId: 2, quantity: 1, unitPrice: 6.49 },
        { productId: 4, quantity: 1, unitPrice: 3.49 },
      ],
      4,
    ),
  ];

  return {
    nextIds: {
      store: 4,
      product: 6,
      purchase: 4,
      item: 7,
    },
    stores,
    products,
    purchases,
  };
}

async function readLocalDb(): Promise<LocalDb> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);

  if (!raw) {
    const initial = seedLocalDb();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }

  try {
    return JSON.parse(raw) as LocalDb;
  } catch {
    // Dado local corrompido: recomeça do zero em vez de quebrar o app.
    const initial = seedLocalDb();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
}

async function writeLocalDb(db: LocalDb): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function createLocalDataRepository(): DataRepository {
  return {
    async listStores() {
      return (await readLocalDb()).stores;
    },

    async createStore(input) {
      const db = await readLocalDb();

      const store: StoreRecord = {
        id: db.nextIds.store++,
        name: input.name,
        address: input.address ?? null,
      };

      db.stores.push(store);
      await writeLocalDb(db);

      return store;
    },

    async updateStore(id, input) {
      const db = await readLocalDb();

      db.stores = db.stores.map((store) =>
        store.id === id ? { ...store, ...input } : store,
      );

      await writeLocalDb(db);

      return db.stores.find((store) => store.id === id);
    },

    async listProducts() {
      return (await readLocalDb()).products;
    },

    async getProductById(id) {
      return (await readLocalDb()).products.find(
        (product) => product.id === id,
      );
    },

    async createProduct(input) {
      const db = await readLocalDb();

      if (
        input.barcode &&
        db.products.some(
          (product) => product.barcode === input.barcode,
        )
      ) {
        throw new Error(
          "Já existe um produto com esse código de barras.",
        );
      }

      const product: ProductRecord = {
        id: db.nextIds.product++,
        name: input.name,
        brand: input.brand ?? null,
        category: input.category ?? null,
        packageSize: input.packageSize ?? null,
        unit: input.unit ?? null,
        barcode: input.barcode ?? null,
        imageUri: input.imageUri ?? null,
        notes: input.notes ?? null,
      };

      db.products.push(product);
      await writeLocalDb(db);

      return product;
    },

    async updateProduct(id, input) {
      const db = await readLocalDb();

      if (
        input.barcode &&
        db.products.some(
          (product) =>
            product.barcode === input.barcode &&
            product.id !== id,
        )
      ) {
        throw new Error(
          "Já existe um produto com esse código de barras.",
        );
      }

      db.products = db.products.map((product) =>
        product.id === id
          ? { ...product, ...input }
          : product,
      );

      await writeLocalDb(db);
    },

    async deleteProduct(id) {
      const db = await readLocalDb();

      const hasPurchases = db.purchases.some((purchase) =>
        purchase.items.some((item) => item.productId === id),
      );

      if (hasPurchases) {
        throw new Error(
          "Este produto tem compras registradas e não pode ser excluído. Exclua as compras primeiro, se quiser removê-lo.",
        );
      }

      db.products = db.products.filter(
        (product) => product.id !== id,
      );

      await writeLocalDb(db);
    },

    async listPurchases() {
      return (await readLocalDb()).purchases;
    },

    async getPurchaseById(id) {
      return (await readLocalDb()).purchases.find(
        (purchase) => purchase.id === id,
      );
    },

    async createPurchase(input) {
      const db = await readLocalDb();

      const items: PurchaseItemRecord[] = input.items.map(
        (line) => ({
          id: db.nextIds.item++,
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          total: calculateItemSubtotal(line),
        }),
      );

      const purchase: PurchaseRecord = {
        id: db.nextIds.purchase++,
        storeId: input.storeId,
        date: input.date,
        notes: input.notes ?? null,
        items,
        total: calculatePurchaseTotal(items),
      };

      db.purchases.push(purchase);
      await writeLocalDb(db);

      return purchase;
    },

    async updatePurchase(id, input) {
      const db = await readLocalDb();

      const index = db.purchases.findIndex(
        (purchase) => purchase.id === id,
      );

      if (index === -1) {
        throw new Error("Compra não encontrada.");
      }

      const items: PurchaseItemRecord[] = input.items.map(
        (line) => ({
          id: db.nextIds.item++,
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          total: calculateItemSubtotal(line),
        }),
      );

      const updated: PurchaseRecord = {
        id,
        storeId: input.storeId,
        date: input.date,
        notes: input.notes ?? null,
        items,
        total: calculatePurchaseTotal(items),
      };

      db.purchases[index] = updated;

      await writeLocalDb(db);

      return updated;
    },

    async deletePurchase(id) {
      const db = await readLocalDb();

      db.purchases = db.purchases.filter(
        (purchase) => purchase.id !== id,
      );

      await writeLocalDb(db);
    },
  };
}

// ---------------------------------------------------------------------------
// Implementação remota — backend real via tRPC.
// ---------------------------------------------------------------------------

type RemoteProductRow = {
  id: number;
  name: string;
  brand: string | null;
  category: string | null;
  packageSize: string | null;
  unit: string | null;
  barcode: string | null;
  imageUri: string | null;
  notes: string | null;
};

type RemotePurchaseRow = {
  id: number;
  storeId: number;
  date: Date;
  total: string;
  notes: string | null;
};

type RemotePurchaseItemRow = {
  id: number;
  productId: number;
  quantity: string;
  unitPrice: string;
  total: string;
};

const mapProduct = (
  row: RemoteProductRow,
): ProductRecord => ({
  id: row.id,
  name: row.name,
  brand: row.brand,
  category: row.category,
  packageSize: row.packageSize,
  unit: row.unit,
  barcode: row.barcode,
  imageUri: row.imageUri,
  notes: row.notes,
});

const mapPurchase = (
  row: RemotePurchaseRow,
  items: RemotePurchaseItemRow[],
): PurchaseRecord => ({
  id: row.id,
  storeId: row.storeId,
  date: row.date.toISOString(),
  total: Number(row.total),
  notes: row.notes,
  items: items.map((item) => ({
    id: item.id,
    productId: item.productId,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice),
    total: Number(item.total),
  })),
});

function createRemoteDataRepository(): DataRepository {
  const client = createVanillaTRPCClient();

  return {
    async listStores() {
      const rows = await client.stores.list.query();

      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        address: row.address,
      }));
    },

    async createStore(input) {
      const row = await client.stores.create.mutate(input);

      if (!row) {
        throw new Error("Não foi possível criar o mercado.");
      }

      return {
        id: row.id,
        name: row.name,
        address: row.address,
      };
    },

    async updateStore(id, input) {
      const row = await client.stores.update.mutate({
        id,
        ...input,
      });

      return row
        ? {
            id: row.id,
            name: row.name,
            address: row.address,
          }
        : undefined;
    },

    async listProducts() {
      const rows = await client.products.list.query();
      return rows.map(mapProduct);
    },

    async getProductById(id) {
      const row = await client.products.getById.query({ id });
      return row ? mapProduct(row) : undefined;
    },

    async createProduct(input) {
      const row = await client.products.create.mutate({
        ...input,
        barcode: input.barcode ?? undefined,
      });

      if (!row) {
        throw new Error(
          "Não foi possível criar o produto.",
        );
      }

      return mapProduct(row);
    },

    async updateProduct(id, input) {
      await client.products.update.mutate({
        id,
        ...input,
        barcode: input.barcode ?? undefined,
      });
    },

    async deleteProduct(id) {
      await client.products.delete.mutate({ id });
    },

    async listPurchases() {
      const rows = await client.purchases.list.query();

      return Promise.all(
        rows.map(async (row) => {
          const items =
            await client.purchases.items.query({
              purchaseId: row.id,
            });

          return mapPurchase(row, items);
        }),
      );
    },

    async getPurchaseById(id) {
      const row =
        await client.purchases.getById.query({ id });

      if (!row) return undefined;

      const items =
        await client.purchases.items.query({
          purchaseId: row.id,
        });

      return mapPurchase(row, items);
    },

    async createPurchase(input) {
      const row =
        await client.purchases.create.mutate(input);

      if (!row) {
        throw new Error(
          "Não foi possível registrar a compra.",
        );
      }

      const items =
        await client.purchases.items.query({
          purchaseId: row.id,
        });

      return mapPurchase(row, items);
    },

    async updatePurchase(id, input) {
      const row =
        await client.purchases.update.mutate({
          id,
          ...input,
        });

      if (!row) {
        throw new Error(
          "Não foi possível atualizar a compra.",
        );
      }

      const items =
        await client.purchases.items.query({
          purchaseId: row.id,
        });

      return mapPurchase(row, items);
    },

    async deletePurchase(id) {
      await client.purchases.delete.mutate({ id });
    },
  };
}

// ---------------------------------------------------------------------------
// Seleção da implementação
// ---------------------------------------------------------------------------

/**
 * Devolve a implementação certa para o usuário atual. As telas chamam só
 * isso — nunca precisam saber se estão em modo demonstração ou conectadas
 * ao backend.
 */
export async function getDataRepository(): Promise<DataRepository> {
  const isDemo = await getDemoSession();

  return isDemo
    ? createLocalDataRepository()
    : createRemoteDataRepository();
}