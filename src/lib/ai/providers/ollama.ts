import {
  AiModelUnavailableError,
  AiNotConfiguredError,
  AiServiceUnavailableError,
  InvalidAiOutputError,
  type AiCompletionRequest,
  type AiCompletionResult,
  type AiProvider,
} from "@/lib/ai/types";

const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";
const DEFAULT_TIMEOUT_MS = 45_000;

interface OllamaChatResponse {
  message?: {
    content?: string;
  };
  error?: string;
}

function normalizeBaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return DEFAULT_OLLAMA_BASE_URL;
  return trimmed.replace(/\/+$/, "");
}

export class OllamaProvider implements AiProvider {
  readonly name = "ollama" as const;

  async generateJson(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const baseUrl = normalizeBaseUrl(process.env.OLLAMA_BASE_URL);
    const model = process.env.OLLAMA_MODEL?.trim();

    if (!model) {
      throw new AiNotConfiguredError(
        "AI model is not configured on the server."
      );
    }

    const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          stream: false,
          format: "json",
          options: {
            temperature: 0.2,
          },
          messages: [
            { role: "system", content: request.systemInstruction },
            { role: "user", content: request.userPrompt },
          ],
        }),
      });

      if (!response.ok) {
        let errorText = "";
        try {
          const errJson = (await response.json()) as { error?: string };
          errorText = errJson.error ?? "";
        } catch {
          // Ignore non-JSON error body
        }

        if (
          response.status === 404 ||
          errorText.toLowerCase().includes("not found") ||
          errorText.toLowerCase().includes("pull")
        ) {
          throw new AiModelUnavailableError(
            "The configured local AI model is not available."
          );
        }

        throw new AiServiceUnavailableError(
          "The local AI service returned an error."
        );
      }

      let payload: OllamaChatResponse;
      try {
        payload = (await response.json()) as OllamaChatResponse;
      } catch {
        throw new InvalidAiOutputError(
          "AI provider returned a non-JSON HTTP response."
        );
      }

      const content = payload.message?.content;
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
        "Unable to connect to the local AI service."
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
