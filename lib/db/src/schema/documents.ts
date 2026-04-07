import { pgTable, text, integer, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const documentStatusEnum = pgEnum("document_status", ["processing", "ready", "error"]);

export const documentsTable = pgTable("documents", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  size: integer("size").notNull(),
  mimeType: text("mime_type").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
  chunkCount: integer("chunk_count").default(0).notNull(),
  status: documentStatusEnum("status").default("processing").notNull(),
  firebaseDocId: text("firebase_doc_id"),
});

export const insertDocumentSchema = createInsertSchema(documentsTable).omit({ uploadedAt: true });
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type Document = typeof documentsTable.$inferSelect;

export const chatMessagesTable = pgTable("chat_messages", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull().references(() => documentsTable.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  sources: text("sources").array().notNull().default([]),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertChatMessageSchema = createInsertSchema(chatMessagesTable).omit({ createdAt: true });
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type ChatMessage = typeof chatMessagesTable.$inferSelect;
