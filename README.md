# DocuMind AI

**Website Link**: [http://localhost:5173/](http://localhost:5173/)

DocuMind AI is a full-stack Retrieval-Augmented Generation (RAG) platform that allows users to upload documents (PDF/TXT) and interact with their content through an AI-powered chat interface.

## Features Let Down
- **Interactive UI**: A sleek React, Vite, and Tailwind CSS frontend interface.
- **RAG Pipeline**: Retrieves and constructs prompt context utilizing BM25 and Groq embeddings/LLM.
- **Responsive Database**: Built with PostgreSQL (via local PGLite fallback) and managed securely via Drizzle ORM.
- **API Server & Routing**: An Express 5 API server generating answers on the fly. 
- **Storage Tracking**: Firebase analytics hook-in combined with an advanced chunked vector store saving capability.

## Local Setup & Execution

### Prerequisites
- Node.js (version 24)
- pnpm
- Valid Groq API Key

### Getting Started

1. Set up your `.env` config inside `artifacts/api-server/.env` containing:
   ```env
   GROQ_API_KEY=your-groq-api-key
   PORT=5000
   NODE_ENV=development
   ```
2. Build the packages and start the application:
   ```bash
   # Launch the frontend
   pnpm --filter @workspace/documind run dev
   
   # Build and launch the API server
   pnpm --filter @workspace/api-server run build
   pnpm --filter @workspace/api-server run start
   ```

3. Open your browser and navigate to the **[Website Link](http://localhost:5173/)** listed above to interact with your knowledge base.
