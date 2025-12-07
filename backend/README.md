# Chess Gemini Chatbot – Backend

Express + MongoDB backend for a Gemini-powered chatbot.  
It purposely refuses to answer questions about **past or upcoming Chess World Cups**.

## Quick start

```bash
cd backend
cp .env.example .env
# Fill GEMINI_API_KEY and MONGODB_URI in .env

npm install
npm run dev
```

API:

- `POST /api/chat`
  - JSON body: `{ "chatId": "some-id", "message": "Hello" }`
  - Response: `{ "reply": "..." }`
