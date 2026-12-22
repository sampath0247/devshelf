import { z } from "zod";

/**
 * Server-side environment variable schema.
 * Never import this module in Client Components.
 */
export const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  AUTH_SECRET: z.string().min(1).optional(),
  AUTH_URL: z.string().url().optional(),
  AI_PROVIDER: z.enum(["ollama", "groq", "gemini"]).default("ollama"),
  OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().min(1).optional(),
  GROQ_API_KEY: z.string().min(1).optional(),
  GROQ_MODEL: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).optional(),
  AI_USER_RPM: z.string().min(1).optional(),
  AI_USER_RPD: z.string().min(1).optional(),
  AI_IP_RPM: z.string().min(1).optional(),
  AI_GLOBAL_RPM: z.string().min(1).optional(),
  AI_GLOBAL_RPD: z.string().min(1).optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function validateServerEnv(): ServerEnv {
  return serverEnvSchema.parse({
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    AUTH_URL: process.env.AUTH_URL,
    AI_PROVIDER: process.env.AI_PROVIDER,
    OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL,
    OLLAMA_MODEL: process.env.OLLAMA_MODEL,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    AI_USER_RPM: process.env.AI_USER_RPM,
    AI_USER_RPD: process.env.AI_USER_RPD,
    AI_IP_RPM: process.env.AI_IP_RPM,
    AI_GLOBAL_RPM: process.env.AI_GLOBAL_RPM,
    AI_GLOBAL_RPD: process.env.AI_GLOBAL_RPD,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });
}
