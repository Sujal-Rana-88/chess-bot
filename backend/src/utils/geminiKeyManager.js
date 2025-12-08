import dotenv from "dotenv";
dotenv.config();

let keys = [
  process.env.GEMINI_API_KEY1,
  process.env.GEMINI_API_KEY2,
  process.env.GEMINI_API_KEY3,
  process.env.GEMINI_API_KEY4,
  process.env.GEMINI_API_KEY5,
].filter((k) => typeof k === "string" && k.trim().length > 0);

if (keys.length === 0) {
  console.warn(
    "⚠ No GEMINI_API_KEYx env vars found. Add GEMINI_API_KEY1 (and optionally 2–5)."
  );
}

let currentIndex = 0;

export function getCurrentKey() {
  if (keys.length === 0) return null;
  return keys[currentIndex];
}

export function rotateKey() {
  if (keys.length <= 1) {
    console.warn(
      "⚠ rotateKey() called but only one (or zero) Gemini keys are configured."
    );
    return getCurrentKey();
  }
  currentIndex = (currentIndex + 1) % keys.length;
  console.log("🔄 Switched to Gemini API key index:", currentIndex + 1);
  return getCurrentKey();
}