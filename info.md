# DocuMind AI Workspace

## Overview

Full-stack AI-powered RAG (Retrieval-Augmented Generation) web application. Users upload PDF/TXT documents and ask questions about their content using AI.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Architecture

### Frontend (`artifacts/documind`)
- React + Vite + Tailwind CSS
- Pages: Dashboard (`/`) and Chat (`/chat/:documentId`)
- Firebase analytics integrated
- `react-dropzone` for file uploads

### Backend (`artifacts/api-server`)
- Express 5 API server
- RAG pipeline with Groq embeddings (`nomic-embed-text-v1_5`)
- Groq LLM (`llama-3.1-8b-instant`) for answer generation
- FAISS-style JSON vector store (stored in `vectorstore/` dir)
- PDF parsing via `pdf-parse`
- Firebase admin SDK available

### Database (`lib/db`)
- `documents` table: tracks uploaded files and processing status
- `chat_messages` table: stores Q&A history per document

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

## API Endpoints

- `POST /api/upload` — Upload PDF/TXT, starts async embedding pipeline
- `GET /api/documents` — List all uploaded documents
- `GET /api/documents/:id` — Get a single document
- `DELETE /api/documents/:id` — Delete document and vector store
- `POST /api/ask` — Ask a question about a document
- `GET /api/documents/:id/history` — Get chat history for a document

## Environment Variables Required

- `GROQ_API_KEY` — Groq API key for embeddings + LLM

## Firebase Config

Project: `raag-d6c8c`
Connected for analytics tracking.
