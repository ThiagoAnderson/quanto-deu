import { relations } from "drizzle-orm";
import { products, purchaseItems, purchases, stores, users } from "./schema.pg";

export const usersRelations = relations(users, ({ many }) => ({
  stores: many(stores),
  products: many(products),
  purchases: many(purchases),
}));

export const storesRelations = relations(stores, ({ one, many }) => ({
  user: one(users, { fields: [stores.userId], references: [users.id] }),
  purchases: many(purchases),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  user: one(users, { fields: [products.userId], references: [users.id] }),
  purchaseItems: many(purchaseItems),
}));

export const purchasesRelations = relations(purchases, ({ one, many }) => ({
  user: one(users, { fields: [purchases.userId], references: [users.id] }),
  store: one(stores, { fields: [purchases.storeId], references: [stores.id] }),
  items: many(purchaseItems),
}));

export const purchaseItemsRelations = relations(purchaseItems, ({ one }) => ({
  purchase: one(purchases, { fields: [purchaseItems.purchaseId], references: [purchases.id] }),
  product: one(products, { fields: [purchaseItems.productId], references: [products.id] }),
}));
