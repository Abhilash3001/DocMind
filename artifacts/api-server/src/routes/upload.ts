import { Router, Request, Response } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse") as (buffer: Buffer) => Promise<{ text: string }>;
import { db, documentsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { buildAndSaveIndex, chunkText } from "../lib/rag.js";
import { logger } from "../lib/logger.js";

const router = Router();

const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    const allowed = ["application/pdf", "text/plain"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF and TXT files are allowed"));
    }
  },
  limits: { fileSize: 50 * 1024 * 1024 },
});

router.post("/upload", upload.single("file"), async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: "No file", message: "No file uploaded" });
    return;
  }

  const documentId = uuidv4();
  const filePath = req.file.path;
  const mimetype = req.file.mimetype;

  await db.insert(documentsTable).values({
    id: documentId,
    name: req.file.originalname,
    size: req.file.size,
    mimeType: mimetype,
    chunkCount: 0,
    status: "processing",
  });

  res.json({ documentId, status: "processing" });

  setImmediate(async () => {
    try {
      let text = "";

      if (mimetype === "application/pdf") {
        const buffer = fs.readFileSync(filePath);
        const parsed = await pdfParse(buffer);
        text = parsed.text;
      } else {
        text = fs.readFileSync(filePath, "utf-8");
      }

      if (!text.trim()) {
        throw new Error("Document appears to be empty or could not be parsed");
      }

      const chunks = chunkText(text, 700, 100);
      buildAndSaveIndex(documentId, chunks);

      await db
        .update(documentsTable)
        .set({ status: "ready", chunkCount: chunks.length })
        .where(eq(documentsTable.id, documentId));

      logger.info({ documentId, chunkCount: chunks.length }, "Document indexed successfully");
    } catch (err) {
      logger.error({ err, documentId }, "Failed to process document");
      await db
        .update(documentsTable)
        .set({ status: "error" })
        .where(eq(documentsTable.id, documentId));
    } finally {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  });
});

export default router;
