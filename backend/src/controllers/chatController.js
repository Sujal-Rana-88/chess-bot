import { GoogleGenAI, ApiError } from "@google/genai";
import { ChatSession } from "../models/ChatSession.js";
import { getCurrentKey, rotateKey } from "../utils/geminiKeyManager.js";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// How many previous messages to send as context
const MAX_HISTORY_MESSAGES = 20;

// Create a client for the current key
function createAI() {
  const apiKey = getCurrentKey();
  if (!apiKey) {
    throw new Error("No Gemini API key configured on the server.");
  }
  return new GoogleGenAI({ apiKey });
}

// Build Gemini contents from stored chat history + current user message
function buildContentsFromSession(sessionMessages, currentUserMessage) {
  const history = (sessionMessages || []).slice(-MAX_HISTORY_MESSAGES);

  const contents = [];

  for (const msg of history) {
    if (!msg?.content) continue;

    // Map Mongo roles to Gemini roles
    const role =
      msg.role === "assistant"
        ? "model"
        : msg.role === "user"
        ? "user"
        : "user";

    contents.push({
      role,
      parts: [{ text: String(msg.content) }],
    });
  }

  // Append current user message
  contents.push({
    role: "user",
    parts: [{ text: String(currentUserMessage) }],
  });

  return contents;
}

// Extract optional sources (from Google Search + URL Context) and append to text
function attachSourcesIfAvailable(response, baseText) {
  try {
    const candidate = response?.candidates?.[0];
    if (!candidate) return baseText;

    const lines = [];
    const groundingChunks =
      candidate.groundingMetadata?.groundingChunks || [];
    const urlMeta = candidate.urlContextMetadata?.urlMetadata || [];

    const urlsFromGrounding = groundingChunks
      .map((chunk) => chunk?.web?.uri)
      .filter(Boolean);

    const urlsFromUrlContext = urlMeta
      .map((m) => m?.retrievedUrl || m?.retrieved_url)
      .filter(Boolean);

    const allUrls = Array.from(
      new Set([...urlsFromGrounding, ...urlsFromUrlContext])
    );

    if (!allUrls.length) return baseText;

    lines.push("");
    lines.push("");
    lines.push("Sources (auto-detected):");
    allUrls.forEach((u, idx) => {
      lines.push(`${idx + 1}. ${u}`);
    });

    return `${baseText}\n${lines.join("\n")}`;
  } catch {
    // If anything goes wrong, just return the plain text
    return baseText;
  }
}

// Main handler
export async function handleChat(req, res) {
  try {
    const { chatId, message } = req.body || {};

    if (!chatId || typeof chatId !== "string") {
      return res.status(400).json({ error: "chatId is required" });
    }
    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "message is required" });
    }

    // Get or create chat session in Mongo
    let session =
      (await ChatSession.findOne({ chatId })) ||
      (await ChatSession.create({ chatId, messages: [] }));

    // System prompt: chess-only bot, + FORCE using web tools for factual stuff
    const systemInstruction = [
      "Today's date is December 2025. Always answer using information relative to this date.",
      "",
      "You are ChessBot — a concise, factual assistant dedicated ONLY to chess.",
      "",
      "Always interpret user questions in the CHESS context whenever possible.",
      "If the user asks something ambiguous like 'world cup', 'champion',",
      "'ratings', 'ranking', 'best player', or 'number 1', ALWAYS assume",
      "they are referring to the chess version (Chess World Cup,",
      "World Chess Champion, FIDE ratings, etc.).",
      "",
      "You may use these sites as primary factual sources when web tools are available:",
      "- FIDE official website: https://www.fide.com",
      "- FIDE World Cup hub: https://worldcup2025.fide.com",
      "- Chess.com news: https://www.chess.com/news",
      "- 2700chess live ratings: https://2700chess.com",
      "",
      "VERY IMPORTANT: For ANY question about recent tournaments, events,",
      "pairings, standings, live or latest ratings, title norms, or",
      "recent results (especially after 2023), you MUST:",
      "1) Use the Google Search tool to fetch the latest information,",
      "2) Prefer sources from FIDE, Chess.com, 2700chess, or other official sites,",
      "3) Base your final answer on these up-to-date sources rather than only",
      "   on your internal training data.",
      "",
      "When URLs are mentioned or obviously relevant (for example FIDE pages,",
      "event sites, or rating lists), use URL Context to deeply read them",
      "before answering.",
      "",
      "Only refuse a question if it has absolutely NO chess interpretation.",
      "If refusing, reply EXACTLY: 'Sorry — I only answer chess-related questions. Ask me anything about chess.'",
      "",
      "If the user asks 'Who are you?' or similar, reply:",
      "'I am ChessBot — a chess assistant focused on chess knowledge and analysis.'",
      "",
      "Be concise and factual. Prefer official chess terminology and notation when appropriate.",
    ].join(" ");

    // Build contents with full conversation context
    const contents = buildContentsFromSession(session.messages, message);

    // Function that sends the request. We can turn tools on/off.
    async function sendRequest({ useTools = true } = {}) {
      const ai = createAI();

      const config = {
        systemInstruction,
        temperature: 0.7,
      };

      if (useTools) {
        // Web tools: Google Search + URL Context (official shapes)
        // Docs: https://ai.google.dev/gemini-api/docs/google-search 
        // Docs: https://ai.google.dev/gemini-api/docs/url-context 
        config.tools = [{ urlContext: {} }, { googleSearch: {} }];
      }

      const response = await ai.models.generateContent({
        model: DEFAULT_MODEL,
        contents,
        config,
      });

      return response;
    }

    let result;

    try {
      // First attempt: with tools (web search + URL context)
      result = await sendRequest({ useTools: true });
    } catch (err) {
      const status = err?.status;

      // Handle rate limit: rotate key + retry once
      if (status === 429) {
        console.warn("❗ Gemini rate limit hit — rotating API key...");
        rotateKey();

        try {
          result = await sendRequest({ useTools: true });
        } catch (retryErr) {
          console.error("Retry after key rotation failed:", retryErr);
          return res.status(429).json({
            error: "Rate limit exceeded on all API keys. Try again later.",
          });
        }
      } else if (err instanceof ApiError) {
        // If tools cause some 4xx issue, fallback to a no-tools call
        console.warn(
          "Gemini tools request failed, retrying without tools:",
          err.message
        );
        try {
          result = await sendRequest({ useTools: false });
        } catch (retryErr) {
          console.error("Retry without tools also failed:", retryErr);
          throw retryErr;
        }
      } else {
        throw err;
      }
    }

    let replyText = result?.text || "I couldn't generate a response.";
    replyText = attachSourcesIfAvailable(result, replyText);

    // Save conversation in Mongo (so future calls have context)
    session.messages.push(
      { role: "user", content: message },
      { role: "assistant", content: replyText }
    );
    await session.save();

    return res.json({ reply: replyText });
  } catch (err) {
    console.error("Chat error:", err);

    if (
      err?.message &&
      err.message.includes("No Gemini API key configured")
    ) {
      return res.status(500).json({
        error:
          "Gemini API key is not configured on the server. Add GEMINI_API_KEY1 in env.",
      });
    }

    if (err?.status === 429) {
      return res.status(429).json({
        error: "Rate limit exceeded. Please try again later.",
      });
    }

    if (err?.status === 401 || err?.status === 403) {
      return res.status(err.status).json({
        error:
          "Gemini API authentication failed. Check your server API keys and billing.",
      });
    }

    return res.status(500).json({
      error: "Something went wrong while talking to the chess chatbot.",
    });
  }
}