import {
  AiModelUnavailableError,
  AiNotConfiguredError,
  AiRateLimitError,
  AiServiceUnavailableError,
  InvalidAiOutputError,
  type AiCompletionRequest,
  type AiCompletionResult,
  type AiProvider,
} from "@/lib/ai/types";

const GROQ_CHAT_COMPLETIONS_URL =
  "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
const DEFAULT_TIMEOUT_MS = 30_000;

interface GroqChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
}

function parseRetryAfterHeader(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const seconds = Number.parseInt(raw.trim(), 10);
  if (Number.isFinite(seconds) && seconds > 0) {
    return seconds;
  }
  return undefined;
}

export class GroqProvider implements AiProvider {
  readonly name = "groq" as const;

  async generateJson(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const apiKey = process.env.GROQ_API_KEY?.trim();
    const model = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;

    if (!apiKey || apiKey === "your-groq-api-key") {
      throw new AiNotConfiguredError(
        "Hosted Groq AI provider is not configured on the server."
      );
    }

    const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_completion_tokens: 4096,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: request.systemInstruction },
            { role: "user", content: request.userPrompt },
          ],
        }),
      });

      if (!response.ok) {
        let errorMessage = "";
        let errorCode = "";
        try {
          const errJson = (await response.json()) as GroqChatCompletionResponse;
          errorMessage = errJson.error?.message?.toLowerCase() ?? "";
          errorCode = errJson.error?.code?.toLowerCase() ?? "";
        } catch {
          // Ignore non-JSON error body
        }

        if (response.status === 401 || response.status === 403) {
          throw new AiNotConfiguredError(
            "Hosted Groq AI credentials are invalid or unauthorized."
          );
        }

        if (
          response.status === 404 ||
          errorCode === "model_not_found" ||
          errorMessage.includes("model") && errorMessage.includes("not found")
        ) {
          throw new AiModelUnavailableError(
            "The configured Groq AI model is unavailable."
          );
        }

        if (
          response.status === 429 ||
          response.status === 413 ||
          errorMessage.includes("rate limit") ||
          errorMessage.includes("quota") ||
          errorMessage.includes("tokens per minute")
        ) {
          const retryAfter = parseRetryAfterHeader(
            response.headers.get("retry-after")
          );
          throw new AiRateLimitError(
            "Shared free AI quota or rate limit has been reached. Please wait and try again later.",
            retryAfter,
            "provider"
          );
        }

        throw new AiServiceUnavailableError(
          "Hosted Groq AI service is temporarily unavailable."
        );
      }

      let payload: GroqChatCompletionResponse;
      try {
        payload = (await response.json()) as GroqChatCompletionResponse;
      } catch {
        throw new InvalidAiOutputError(
          "Groq AI provider returned a non-JSON HTTP response."
        );
      }

      const content = payload.choices?.[0]?.message?.content;
      if (!content || !content.trim()) {
        throw new InvalidAiOutputError("AI returned an empty text payload.");
      }

      return {
        text: content,
        model,
        provider: this.name,
      };
    } catch (error) {
      if (
        error instanceof AiNotConfiguredError ||
        error instanceof AiModelUnavailableError ||
        error instanceof AiRateLimitError ||
        error instanceof AiServiceUnavailableError ||
        error instanceof InvalidAiOutputError
      ) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new AiServiceUnavailableError(
          "AI schema generation timed out. Please try a simpler prompt or try again."
        );
      }

      throw new AiServiceUnavailableError(
        "Unable to connect to the hosted Groq AI service."
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
