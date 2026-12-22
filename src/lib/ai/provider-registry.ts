import { GeminiProvider } from "@/lib/ai/providers/gemini";
import { GroqProvider } from "@/lib/ai/providers/groq";
import { OllamaProvider } from "@/lib/ai/providers/ollama";
import { AiNotConfiguredError, type AiProvider } from "@/lib/ai/types";

export function getAiProvider(): AiProvider {
  const configured = (process.env.AI_PROVIDER?.trim() || "ollama").toLowerCase();

  if (configured === "ollama") {
    return new OllamaProvider();
  }

  if (configured === "groq") {
    return new GroqProvider();
  }

  if (configured === "gemini") {
    return new GeminiProvider();
  }

  throw new AiNotConfiguredError("Configured AI provider is not supported.");
}
