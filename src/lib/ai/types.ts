export type AiProviderName = "ollama" | "groq" | "gemini";

export interface AiCompletionRequest {
  systemInstruction: string;
  userPrompt: string;
  timeoutMs?: number;
}

export interface AiCompletionResult {
  text: string;
  model: string;
  provider: AiProviderName;
}

export interface AiProvider {
  readonly name: AiProviderName;
  generateJson(request: AiCompletionRequest): Promise<AiCompletionResult>;
}

export class AiNotConfiguredError extends Error {
  constructor(
    message = "AI provider is not configured on the server."
  ) {
    super(message);
    this.name = "AiNotConfiguredError";
  }
}

export class AiModelUnavailableError extends Error {
  constructor(
    message = "The configured AI model is unavailable on the AI provider."
  ) {
    super(message);
    this.name = "AiModelUnavailableError";
  }
}

export type AiRateLimitScope = "user" | "global" | "provider";

export class AiRateLimitError extends Error {
  retryAfterSeconds?: number;
  scope?: AiRateLimitScope;

  constructor(
    message = "AI service rate limit exceeded. Please wait and try again.",
    retryAfterSeconds?: number,
    scope?: AiRateLimitScope
  ) {
    super(message);
    this.name = "AiRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
    this.scope = scope;
  }
}

export class AiServiceUnavailableError extends Error {
  constructor(
    message = "AI schema generation service is temporarily unavailable."
  ) {
    super(message);
    this.name = "AiServiceUnavailableError";
  }
}

export class InvalidAiOutputError extends Error {
  details?: string[];

  constructor(
    message = "AI returned a schema specification that failed validation.",
    details?: string[]
  ) {
    super(message);
    this.name = "InvalidAiOutputError";
    this.details = details;
  }
}
