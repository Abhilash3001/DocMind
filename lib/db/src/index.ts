import { drizzle } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema/index.js";
import path from "path";
import os from "os";

// Use a file-based sqlite-like pg db via pglite
const dbPath = path.resolve(os.tmpdir(), "documind-pglite");
export const client = new PGlite(dbPath);
export const db = drizzle(client, { schema });

client.waitReady.then(() => {
  client.exec(`
    DO $$ BEGIN
      CREATE TYPE document_status AS ENUM ('processing', 'ready', 'error');
    EXCEPTION
        WHEN duplicate_object THEN null;
    END $$;

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      uploaded_at TIMESTAMP NOT NULL DEFAULT NOW(),
      chunk_count INTEGER NOT NULL DEFAULT 0,
      status document_status NOT NULL DEFAULT 'processing',
      firebase_doc_id TEXT
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      sources TEXT[] NOT NULL DEFAULT '{}',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `).catch(console.error);
});

export * from "./schema/index.js";
