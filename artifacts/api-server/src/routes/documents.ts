import { Router, Request, Response } from "express";
import { db, documentsTable, chatMessagesTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { deleteVectorStore } from "../lib/rag.js";
import { GetDocumentParams, DeleteDocumentParams, GetChatHistoryParams } from "@workspace/api-zod";

const router = Router();

router.get("/documents", async (_req: Request, res: Response) => {
  const docs = await db
    .select()
    .from(documentsTable)
    .orderBy(desc(documentsTable.uploadedAt));
  res.json(
    docs.map((d) => ({
      id: d.id,
      name: d.name,
      size: d.size,
      mimeType: d.mimeType,
      uploadedAt: d.uploadedAt.toISOString(),
      chunkCount: d.chunkCount,
      status: d.status,
    }))
  );
});

router.get("/documents/:documentId", async (req: Request, res: Response) => {
  const parsed = GetDocumentParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Bad request", message: "Invalid document ID" });
    return;
  }
  const { documentId } = parsed.data;

  const [doc] = await db
    .select()
    .from(documentsTable)
    .where(eq(documentsTable.id, documentId));

  if (!doc) {
    res.status(404).json({ error: "Not found", message: "Document not found" });
    return;
  }

  res.json({
    id: doc.id,
    name: doc.name,
    size: doc.size,
    mimeType: doc.mimeType,
    uploadedAt: doc.uploadedAt.toISOString(),
    chunkCount: doc.chunkCount,
    status: doc.status,
  });
});

router.delete("/documents/:documentId", async (req: Request, res: Response) => {
  const parsed = DeleteDocumentParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Bad request", message: "Invalid document ID" });
    return;
  }
  const { documentId } = parsed.data;

  const [doc] = await db
    .select()
    .from(documentsTable)
    .where(eq(documentsTable.id, documentId));

  if (!doc) {
    res.status(404).json({ error: "Not found", message: "Document not found" });
    return;
  }

  await db.delete(chatMessagesTable).where(eq(chatMessagesTable.documentId, documentId));
  await db.delete(documentsTable).where(eq(documentsTable.id, documentId));
  deleteVectorStore(documentId);

  res.json({ success: true, message: "Document deleted" });
});

router.get("/documents/:documentId/history", async (req: Request, res: Response) => {
  const parsed = GetChatHistoryParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Bad request", message: "Invalid document ID" });
    return;
  }
  const { documentId } = parsed.data;

  const messages = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.documentId, documentId))
    .orderBy(chatMessagesTable.createdAt);

  res.json(
    messages.map((m) => ({
      id: m.id,
      documentId: m.documentId,
      question: m.question,
      answer: m.answer,
      sources: m.sources,
      createdAt: m.createdAt.toISOString(),
    }))
  );
});

export default router;
