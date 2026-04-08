import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";

export interface FirestoreDocument {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
  status: "processing" | "ready" | "error";
  chunkCount: number;
}

export interface FirestoreMessage {
  id: string;
  question: string;
  answer: string;
  sources: string[];
  createdAt: string;
}

const DOCUMENTS_COL = "documents";

function messagesCol(documentId: string) {
  return collection(db, DOCUMENTS_COL, documentId, "messages");
}

export async function saveDocument(data: FirestoreDocument): Promise<void> {
  await setDoc(doc(db, DOCUMENTS_COL, data.id), {
    ...data,
    uploadedAt: Timestamp.fromDate(new Date(data.uploadedAt)),
  });
}

export async function updateDocumentStatus(
  documentId: string,
  status: FirestoreDocument["status"],
  chunkCount?: number
): Promise<void> {
  const ref = doc(db, DOCUMENTS_COL, documentId);
  const updates: Record<string, unknown> = { status };
  if (chunkCount !== undefined) updates.chunkCount = chunkCount;
  await updateDoc(ref, updates);
}

export async function deleteFirestoreDocument(documentId: string): Promise<void> {
  const msgSnap = await getDocs(messagesCol(documentId));
  await Promise.all(msgSnap.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, DOCUMENTS_COL, documentId));
}

export async function getFirestoreDocument(documentId: string): Promise<FirestoreDocument | null> {
  const snap = await getDoc(doc(db, DOCUMENTS_COL, documentId));
  if (!snap.exists()) return null;
  return snapToDocument(snap.id, snap.data());
}

export function subscribeDocuments(
  callback: (docs: FirestoreDocument[]) => void
): Unsubscribe {
  return onSnapshot(collection(db, DOCUMENTS_COL), (snap) => {
    const docs = snap.docs.map((d) => snapToDocument(d.id, d.data()));
    docs.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
    callback(docs);
  });
}

export function subscribeDocument(
  documentId: string,
  callback: (doc: FirestoreDocument | null) => void
): Unsubscribe {
  return onSnapshot(doc(db, DOCUMENTS_COL, documentId), (snap) => {
    callback(snap.exists() ? snapToDocument(snap.id, snap.data()) : null);
  });
}

export async function saveMessage(
  documentId: string,
  data: Omit<FirestoreMessage, "id" | "createdAt">
): Promise<string> {
  const ref = await addDoc(messagesCol(documentId), {
    ...data,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export function subscribeMessages(
  documentId: string,
  callback: (messages: FirestoreMessage[]) => void
): Unsubscribe {
  const q = query(messagesCol(documentId), orderBy("createdAt", "asc"));
  return onSnapshot(q, (snap) => {
    const messages = snap.docs.map((d) => snapToMessage(d.id, d.data()));
    callback(messages);
  });
}

function snapToDocument(id: string, data: Record<string, unknown>): FirestoreDocument {
  const uploadedAt =
    data.uploadedAt instanceof Timestamp
      ? data.uploadedAt.toDate().toISOString()
      : typeof data.uploadedAt === "string"
      ? data.uploadedAt
      : new Date().toISOString();
  return {
    id,
    name: data.name as string,
    size: data.size as number,
    mimeType: data.mimeType as string,
    uploadedAt,
    status: data.status as FirestoreDocument["status"],
    chunkCount: (data.chunkCount as number) ?? 0,
  };
}

function snapToMessage(id: string, data: Record<string, unknown>): FirestoreMessage {
  const createdAt =
    data.createdAt instanceof Timestamp
      ? data.createdAt.toDate().toISOString()
      : new Date().toISOString();
  return {
    id,
    question: data.question as string,
    answer: data.answer as string,
    sources: (data.sources as string[]) ?? [],
    createdAt,
  };
}
