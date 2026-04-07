import fs from "fs";
import path from "path";

const VECTORSTORE_DIR = path.resolve(process.cwd(), "vectorstore");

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

// --- TF-IDF Retrieval (no embedding API needed) ---

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function termFrequency(tokens: string[], term: string): number {
  const count = tokens.filter((t) => t === term).length;
  return count / tokens.length;
}

function buildIdf(chunks: string[]): Map<string, number> {
  const idf = new Map<string, number>();
  const N = chunks.length;
  const tokenizedChunks = chunks.map(tokenize);

  const termDocCount = new Map<string, number>();
  for (const tokens of tokenizedChunks) {
    const unique = new Set(tokens);
    for (const term of unique) {
      termDocCount.set(term, (termDocCount.get(term) ?? 0) + 1);
    }
  }

  for (const [term, df] of termDocCount.entries()) {
    idf.set(term, Math.log((N - df + 0.5) / (df + 0.5) + 1));
  }
  return idf;
}

function bm25Score(
  queryTokens: string[],
  docTokens: string[],
  idf: Map<string, number>,
  k1 = 1.5,
  b = 0.75,
  avgdl = 150
): number {
  const dl = docTokens.length;
  let score = 0;
  for (const term of queryTokens) {
    const tf = docTokens.filter((t) => t === term).length;
    if (tf === 0) continue;
    const idfVal = idf.get(term) ?? 0;
    const numerator = tf * (k1 + 1);
    const denominator = tf + k1 * (1 - b + b * (dl / avgdl));
    score += idfVal * (numerator / denominator);
  }
  return score;
}

interface VectorStore {
  chunks: string[];
  tokenizedChunks: string[][];
  idf: Record<string, number>;
  avgdl: number;
}

export function getVectorStorePath(documentId: string): string {
  return path.join(VECTORSTORE_DIR, `${documentId}.json`);
}

export function buildAndSaveIndex(documentId: string, chunks: string[]): void {
  if (!fs.existsSync(VECTORSTORE_DIR)) {
    fs.mkdirSync(VECTORSTORE_DIR, { recursive: true });
  }
  const tokenizedChunks = chunks.map(tokenize);
  const idfMap = buildIdf(chunks);
  const idf: Record<string, number> = {};
  for (const [k, v] of idfMap.entries()) idf[k] = v;
  const avgdl = tokenizedChunks.reduce((s, t) => s + t.length, 0) / tokenizedChunks.length;

  const store: VectorStore = { chunks, tokenizedChunks, idf, avgdl };
  fs.writeFileSync(getVectorStorePath(documentId), JSON.stringify(store));
}

export function loadVectorStore(documentId: string): VectorStore | null {
  const storePath = getVectorStorePath(documentId);
  if (!fs.existsSync(storePath)) return null;
  return JSON.parse(fs.readFileSync(storePath, "utf-8")) as VectorStore;
}

export function deleteVectorStore(documentId: string): void {
  const storePath = getVectorStorePath(documentId);
  if (fs.existsSync(storePath)) fs.unlinkSync(storePath);
}

export function retrieveTopK(store: VectorStore, query: string, k = 4): string[] {
  const queryTokens = tokenize(query);
  const idfMap = new Map(Object.entries(store.idf));
  const avgdl = store.avgdl;

  const scores = store.tokenizedChunks.map((docTokens, idx) => ({
    score: bm25Score(queryTokens, docTokens, idfMap, 1.5, 0.75, avgdl),
    chunk: store.chunks[idx],
  }));

  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, k).map((s) => s.chunk);
}
