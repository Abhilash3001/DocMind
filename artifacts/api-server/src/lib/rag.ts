import fs from "fs";
import path from "path";
import { Groq } from "groq-sdk";

const VECTORSTORE_DIR = path.resolve(process.cwd(), "vectorstore");

const groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const embeddings: number[][] = [];
  for (const text of texts) {
    const response = await groqClient.embeddings.create({
      model: "nomic-embed-text-v1_5",
      input: text.slice(0, 8192),
    });
    embeddings.push(response.data[0].embedding);
  }
  return embeddings;
}

export async function embedQuery(query: string): Promise<number[]> {
  const response = await groqClient.embeddings.create({
    model: "nomic-embed-text-v1_5",
    input: query.slice(0, 8192),
  });
  return response.data[0].embedding;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

interface VectorStore {
  chunks: string[];
  embeddings: number[][];
}

export function getVectorStorePath(documentId: string): string {
  return path.join(VECTORSTORE_DIR, `${documentId}.json`);
}

export function saveVectorStore(documentId: string, chunks: string[], embeddings: number[][]): void {
  if (!fs.existsSync(VECTORSTORE_DIR)) {
    fs.mkdirSync(VECTORSTORE_DIR, { recursive: true });
  }
  const store: VectorStore = { chunks, embeddings };
  fs.writeFileSync(getVectorStorePath(documentId), JSON.stringify(store));
}

export function loadVectorStore(documentId: string): VectorStore | null {
  const storePath = getVectorStorePath(documentId);
  if (!fs.existsSync(storePath)) return null;
  const data = fs.readFileSync(storePath, "utf-8");
  return JSON.parse(data) as VectorStore;
}

export function deleteVectorStore(documentId: string): void {
  const storePath = getVectorStorePath(documentId);
  if (fs.existsSync(storePath)) {
    fs.unlinkSync(storePath);
  }
}

export function retrieveTopK(store: VectorStore, queryEmbedding: number[], k = 4): string[] {
  const similarities = store.embeddings.map((emb, idx) => ({
    score: cosineSimilarity(emb, queryEmbedding),
    chunk: store.chunks[idx],
  }));
  similarities.sort((a, b) => b.score - a.score);
  return similarities.slice(0, k).map((s) => s.chunk);
}

export function chunkText(text: string, chunkSize = 700, chunkOverlap = 100): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    chunks.push(text.slice(start, end));
    if (end === text.length) break;
    start = end - chunkOverlap;
  }
  return chunks;
}
