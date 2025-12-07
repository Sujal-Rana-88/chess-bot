import dotenv from "dotenv";
dotenv.config();

let keys = [
  process.env.GEMINI_API_KEY1,
  process.env.GEMINI_API_KEY2,
  process.env.GEMINI_API_KEY3,
  process.env.GEMINI_API_KEY4,
  process.env.GEMINI_API_KEY5
].filter(Boolean);

let currentIndex = 0;

export function getCurrentKey() {
  return keys[currentIndex];
}

export function rotateKey() {
  currentIndex = (currentIndex + 1) % keys.length;
  console.log("🔄 Switched to API key:", currentIndex + 1);
}
