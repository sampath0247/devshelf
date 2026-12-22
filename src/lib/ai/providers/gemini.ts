import { GoogleGenAI } from "@google/genai";
import {
  AiNotConfiguredError,
  AiRateLimitError,
  AiServiceUnavailableError,
  InvalidAiOutputError,
  type AiCompletionRequest,
  type AiCompletionResult,
  type AiProvider,
} from "@/lib/ai/types";

const DEFAULT_TIMEOUT_MS = 30_000;

export class GeminiProvider implements AiProvider {
  readonly name = "gemini" as const;

  async generateJson(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim();

    if (!apiKey || apiKey === "your-gemini-api-key" || !model) {
      throw new AiNotConfiguredError(
        "Hosted AI provider is not configured on the server."
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new AiServiceUnavailableError("AI request timed out."));
      }, timeoutMs);
    });

    const generatePromise = ai.models.generateContent({
      model,
      contents: request.userPrompt,
      config: {
        systemInstruction: request.systemInstruction,
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });

    try {
      const response = await Promise.race([generatePromise, timeoutPromise]);
      const text = response.text;
      if (!text) {
        throw new InvalidAiOutputError("AI returned an empty text payload.");
      }
      return {
        text,
        model,
        provider: this.name,
      };
    } catch (error) {
      if (
        error instanceof AiNotConfiguredError ||
        error instanceof AiServiceUnavailableError ||
        error instanceof InvalidAiOutputError
      ) {
        throw error;
      }

      const status =
        error && typeof error === "object"
          ? (error as { status?: unknown }).status
          : undefined;
      const message =
        error instanceof Error ? error.message.toLowerCase() : "";

      if (
        status === 429 ||
        message.includes("rate limit") ||
        message.includes("resource_exhausted") ||
        message.includes("quota")
      ) {
        throw new AiRateLimitError();
      }

      if (
        status === 401 ||
        status === 403 ||
        message.includes("api key") ||
        message.includes("permission")
      ) {
        throw new AiNotConfiguredError(
          "Hosted AI provider credentials are invalid or unauthorized."
        );
      }

      throw new AiServiceUnavailableError();
    }
  }
}
