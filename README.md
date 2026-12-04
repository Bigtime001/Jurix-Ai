# Jurix AI

**Legal Intelligence, Reimagined.**

Jurix AI is an AI-powered legal research and learning platform designed for law students, lawyers and legal researchers. It specialises in Nigerian law while supporting questions from other legal jurisdictions.

## Live Demo

[Try Jurix AI](https://jurix-ai-jurix-ai.vercel.app/)

Note: The backend is hosted on Render's free tier, so the initial request might take a minute or two to load.

## Features

- User authentication and email verification.
- Password recovery and account management.
- Real-time AI response streaming.
- Conversation history and management.
- Retrieval-Augmented Generation (RAG).
- Semantic and keyword-based legal document search.
- Light and dark mode.
- Responsive mobile and desktop interface.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Backend programming |
| FastAPI | REST API development |
| React | Frontend development |
| Vite | Frontend development environment |
| Supabase | PostgreSQL database |
| pgvector | Vector storage and similarity search |
| Google Gemini | AI response generation and embeddings |

## Backend Structure

| File | Purpose |
|---|---|
| `main.py` | Handles authentication, registration, email verification and account management. |
| `database.py` | Establishes the Supabase database connection. |
| `conversations.py` | Manages conversations, messages and response streaming. |
| `ai_engine.py` | Handles AI generation, legal reasoning instructions and model fallbacks. |
| `embeddings.py` | Converts legal documents and queries into vector embeddings. |
| `legal_ingestion.py` | Extracts and processes legal documents. |
| `legal_chunking.py` | Divides legal documents into searchable passages. |
| `ingest_constitution.py` | Generates and stores constitutional document embeddings. |
| `legal_search.py` | Performs hybrid legal document searches. |
| `legal_context.py` | Prepares retrieved legal passages for the AI model. |
| `requirements.txt` | Lists Python dependencies. |

## Frontend Structure

| File | Purpose |
|---|---|
| `main.jsx` | Application entry point and routing. |
| `App.jsx` | Landing page. |
| `Dashboard.jsx` | Main AI chat interface and settings. |
| `Dashboard.css` | Dashboard styling. |
| `signup.jsx` | Account registration. |
| `login.jsx` | User login. |
| `verifyemail.jsx` | Email verification. |
| `GuestRoute.jsx` | Guest route protection. |
| `package.json` | Frontend dependencies and scripts. |
| `vite.config.js` | Vite configuration and development API proxy. |

## How It Works

1. The user submits a legal question.
2. The backend converts the question into a vector embedding.
3. Relevant legal passages are retrieved from Supabase using hybrid search.
4. Retrieved passages and conversation context are supplied to Gemini.
5. The AI generates a response and streams it to the frontend.
6. The completed conversation is stored in the database.

## Installation

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

Configure the required environment variables in `backend/.env`, including Supabase credentials, Gemini API key and email credentials.

Start the backend:

```bash
python -m uvicorn main:app --reload
```

### Frontend

From the project root:

```bash
npm ci
npm run dev
```

The application will be available at `http://localhost:5173`.

A configured Supabase database with the required tables, database functions and legal document embeddings is necessary for full functionality.

## Security

- Argon2 password hashing.
- HttpOnly session cookies.
- Hashed session tokens.
- Time-limited email verification codes.
- Authenticated conversation access.

## Future Improvements

- Expand the legal database with legislation and judicial decisions.
- Improve legal citation accuracy.
- Implement production-grade rate limiting.
- Expand jurisdiction-specific legal retrieval.

## Disclaimer

Jurix AI is an experimental legal research and educational tool. AI-generated responses may contain inaccuracies and should not be treated as professional legal advice.

## Project Status

under active development and more features will be shipped by me with time ❤️!
