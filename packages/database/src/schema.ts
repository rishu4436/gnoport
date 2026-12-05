import { bigint, integer, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey();
const chain = () => text("chain_id").notNull();

export const users = pgTable("users", { id: id(), createdAt: timestamp("created_at", { withTimezone: true }).notNull() });
export const wallets = pgTable("wallets", {
  id: id(),
  userId: text("user_id").notNull(),
  chainId: chain(),
  address: text("address").notNull(),
}, (table) => [uniqueIndex("wallets_chain_address").on(table.chainId, table.address)]);
export const sessions = pgTable("sessions", {
  id: id(),
  userId: text("user_id").notNull(),
  chainId: chain(),
  address: text("address").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const projects = pgTable("projects", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  ownerAddress: text("owner_address").notNull(),
  chainId: chain(),
  visibility: text("visibility").notNull(),
  verification: text("verification").notNull(),
});
export const projectMembers = pgTable("project_members", {
  projectId: text("project_id").notNull(),
  address: text("address").notNull(),
  role: text("role").notNull(),
}, (table) => [primaryKey({ columns: [table.projectId, table.address] })]);
export const tokens = pgTable("tokens", {
  id: id(),
  projectId: text("project_id"),
  chainId: chain(),
  packagePath: text("package_path").notNull(),
  symbol: text("symbol").notNull(),
  decimals: integer("decimals"),
});
export const widgetConfigurations = pgTable("widget_configurations", {
  id: id(),
  projectId: text("project_id").notNull(),
  version: integer("version").notNull(),
  configJson: text("config_json").notNull(),
});
export const magicLinks = pgTable("magic_links", { id: id(), projectId: text("project_id").notNull(), code: text("code").notNull().unique() });
export const transactionIntents = pgTable("transaction_intents", {
  id: id(),
  chainId: chain(),
  hash: text("hash"),
  status: text("status").notNull(),
  amount: bigint("amount", { mode: "bigint" }),
}, (table) => [uniqueIndex("tx_chain_hash").on(table.chainId, table.hash)]);
export const analyticsEvents = pgTable("analytics_events", { id: id(), projectId: text("project_id").notNull(), kind: text("kind").notNull() });
export const apiKeys = pgTable("api_keys", { id: id(), projectId: text("project_id").notNull(), hash: text("hash").notNull() });
export const webhookEndpoints = pgTable("webhook_endpoints", { id: id(), projectId: text("project_id").notNull(), url: text("url").notNull() });
export const auditLogs = pgTable("audit_logs", { id: id(), action: text("action").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull() });
