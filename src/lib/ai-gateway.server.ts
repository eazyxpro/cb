import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export function createAiGateway() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error(
      "Missing GEMINI_API_KEY. Add your Google AI Studio Gemini API key to Vercel Environment Variables for Production and Preview, then redeploy.",
    );
  }
  return createOpenAICompatible({
    name: "google-gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    supportsStructuredOutputs: false,
    headers: {
      Authorization: `Bearer ${key}`,
    },
  });
}

export const CHAT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
