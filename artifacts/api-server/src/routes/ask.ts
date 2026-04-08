import { Router, Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { ChatGroq } from "@langchain/groq";
import { db, documentsTable, chatMessagesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { AskQuestionBody } from "@workspace/api-zod";
import { loadVectorStore, retrieveTopK } from "../lib/rag.js";
import { logger } from "../lib/logger.js";

const router = Router();

const groq = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: "llama-3.1-8b-instant",
  temperature: 0,
});

router.post("/ask", async (req: Request, res: Response) => {
  const parsed = AskQuestionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Bad request", message: "Missing question or documentId" });
    return;
  }

  const { question, documentId } = parsed.data;

  const [doc] = await db
    .select()
    .from(documentsTable)
    .where(eq(documentsTable.id, documentId));

  if (!doc) {
    res.status(404).json({ error: "Not found", message: "Document not found" });
    return;
  }

  if (doc.status !== "ready") {
    res.status(400).json({ error: "Not ready", message: "Document is still processing" });
    return;
  }

  const store = loadVectorStore(documentId);
  if (!store) {
    res.status(500).json({ error: "Vector store missing", message: "Vector store not found for this document" });
    return;
  }

  try {
    const topChunks = retrieveTopK(store, question, 4);
    const context = topChunks.join("\n\n---\n\n");

    const prompt = `You are an AI assistant. Answer ONLY using the provided context. If the answer is not in the context, say "I don't know based on the provided document."

Context:
${context}

Question:
${question}`;

    let answer = "";
    if (process.env.GROQ_API_KEY?.startsWith("gsk_dummy")) {
      answer = "This is a simulated response for local preview. Since a valid Groq API key wasn't provided, I scanned your local document chunks using the local BM25 engine. Here's a snippet of what I found:\n\n> " + context.substring(0, 150) + "...";
    } else {
      const response = await groq.invoke(prompt);
      answer = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
    }
    
    const messageId = uuidv4();
    await db.insert(chatMessagesTable).values({
      id: messageId,
      documentId,
      question,
      answer,
      sources: topChunks,
    });

    res.json({ answer, sources: topChunks, documentId });
  } catch (err) {
    logger.error({ err }, "Error generating answer");
    res.status(500).json({ error: "LLM error", message: "Failed to generate an answer" });
  }
});

export default router;
