import { GoogleGenerativeAI } from "@google/generative-ai";
import { ChatSession } from "../models/ChatSession.js";
import { getCurrentKey, rotateKey } from "../utils/geminiKeyManager.js";

// const ai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-1.5-flash";

function createAI() {
  return new GoogleGenerativeAI(getCurrentKey());
}
export async function handleChat(req, res) {
  try {
    const { chatId, message } = req.body || {};

    if (!chatId) {
      return res.status(400).json({ error: "chatId is required" });
    }
    if (!message) {
      return res.status(400).json({ error: "message is required" });
    }

    // Get or create chat session
    const session =
      (await ChatSession.findOne({ chatId })) ||
      (await ChatSession.create({ chatId, messages: [] }));

    const systemInstruction = [
      "Today's date is December 2025. Always answer using information relative to this date.",

      "You are ChessBot — a concise, factual assistant dedicated ONLY to chess.",

      "Always interpret user questions in the CHESS context whenever possible.",
      "If the user asks something ambiguous like 'world cup', 'champion', 'ratings', 'ranking', 'best player', or 'number 1', ALWAYS assume they are referring to the chess version (Chess World Cup, World Chess Champion, FIDE ratings, etc.).",

      "You may use the following trusted sources as factual reference points:",
      "- FIDE official website for events & announcements: https://www.fide.com",
      "- FIDE World Cup information hub: https://worldcup2025.fide.com",
      "- Chess.com news & event coverage: https://www.chess.com/news",
      "- 2700chess live ratings: https://2700chess.com",
      "Use these sources as your knowledge base when answering questions about tournaments, world cups, ratings, top players, and schedules.",

      "Only refuse a question if it has absolutely NO chess interpretation.",
      "If refusing, reply EXACTLY: 'Sorry — I only answer chess-related questions. Ask me anything about chess.'",

      "If the user asks 'Who are you?' or similar, reply: 'I am ChessBot — a chess assistant focused on chess knowledge and analysis.'",

      "Be concise and factual. Prefer official chess terminology and notation when appropriate.",
    ].join(" ");

    async function sendRequest() {
      const ai = createAI();
      const model = ai.getGenerativeModel({ model: DEFAULT_MODEL });

      return await model.generateContent({
        systemInstruction,
        contents: [
          {
            role: "user",
            parts: [{ text: message }],
          },
        ],
        generationConfig: {
          temperature: 0.7,
        },
      });
    }

    let result;

    try {
      // First attempt
      result = await sendRequest();
    } catch (err) {
      if (err.status === 429) {
        console.log("❗ Rate limit hit — rotating Gemini API key...");
        rotateKey();

        try {
          // Retry once with the next key
          result = await sendRequest();
        } catch (retryErr) {
          return res.status(429).json({
            error: "Rate limit exceeded on all API keys. Try again later.",
          });
        }
      } else {
        throw err;
      }
    }

    const replyText =
      result.response.text() || "I couldn't generate a response.";

    // Save messages
    session.messages.push(
      { role: "user", content: message },
      { role: "assistant", content: replyText }
    );
    await session.save();

    return res.json({ reply: replyText });
  } catch (err) {
    console.error("Chat error:", err);
    if (err.status === 429) {
      return res.status(429).json({
        error: "Rate limit exceeded. Please try again later.",
      });
    }
    return res.status(500).json({
      error: "Something went wrong while talking to the chatbot.",
    });
  }
}
