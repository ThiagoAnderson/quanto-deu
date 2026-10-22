import {
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["user", "admin"]);

export const users = pgTable(
  "users",
  {
    id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
    openId: varchar("openId", { length: 64 }).notNull().unique(),
    name: text("name"),
    email: varchar("email", { length: 320 }),
    loginMethod: varchar("loginMethod", { length: 64 }),
    role: userRoleEnum("role").default("user").notNull(),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updatedAt", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    lastSignedIn: timestamp("lastSignedIn", { withTimezone: true }).defaultNow().notNull(),
  },
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const stores = pgTable(
  "stores",
  {
    id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
    userId: integer("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    address: text("address"),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updatedAt", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => ({
    userIdx: index("stores_user_idx").on(table.userId),
  }),
);

export type Store = typeof stores.$inferSelect;
export type InsertStore = typeof stores.$inferInsert;

export const products = pgTable(
  "products",
  {
    id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
    userId: integer("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    brand: varchar("brand", { length: 120 }),
    category: varchar("category", { length: 80 }),
    packageSize: varchar("packageSize", { length: 60 }),
    unit: varchar("unit", { length: 30 }),
    barcode: varchar("barcode", { length: 64 }),
    imageUri: text("imageUri"),
    notes: text("notes"),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updatedAt", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => ({
    userBarcodeUnique: uniqueIndex("products_user_barcode_unique").on(
      table.userId,
      table.barcode,
    ),
    userNameIdx: index("products_user_name_idx").on(table.userId, table.name),
  }),
);

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

export const purchases = pgTable(
  "purchases",
  {
    id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
    userId: integer("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    storeId: integer("storeId")
      .notNull()
      .references(() => stores.id, { onDelete: "restrict" }),
    date: timestamp("date", { withTimezone: true }).notNull(),
    total: numeric("total", { precision: 10, scale: 2 }).notNull().default("0"),
    notes: text("notes"),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updatedAt", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => ({
    userDateIdx: index("purchases_user_date_idx").on(table.userId, table.date),
    storeIdx: index("purchases_store_idx").on(table.storeId),
  }),
);

export type Purchase = typeof purchases.$inferSelect;
export type InsertPurchase = typeof purchases.$inferInsert;

export const purchaseItems = pgTable(
  "purchase_items",
  {
    id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
    purchaseId: integer("purchaseId")
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    productId: integer("productId")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    quantity: numeric("quantity", { precision: 10, scale: 3 }).notNull().default("1"),
    unitPrice: numeric("unitPrice", { precision: 10, scale: 2 }).notNull(),
    total: numeric("total", { precision: 10, scale: 2 }).notNull(),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    purchaseIdx: index("purchase_items_purchase_idx").on(table.purchaseId),
    productIdx: index("purchase_items_product_idx").on(table.productId),
  }),
);

export type PurchaseItem = typeof purchaseItems.$inferSelect;
export type InsertPurchaseItem = typeof purchaseItems.$inferInsert;