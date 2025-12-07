# Chess Chatbot (Next.js + Express + MongoDB)

This project is split into:

- `backend/` – Node + Express + MongoDB + Gemini API
- `frontend/` – Next.js chat UI

The bot mainly build to answer all questions related to chess.

## Setup

1. Create a Gemini API key in Google AI Studio.
2. Run MongoDB locally or provide a cloud MongoDB URI.

### Backend

```bash
cd backend
cp .env.example .env
# Fill in GEMINI_API_KEY, MONGODB_URI, etc.

npm install
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

API:

- `POST /api/chat`
  - JSON body: `{ "chatId": "some-id", "message": "Hello" }`
  - Response: `{ "reply": "..." }`
