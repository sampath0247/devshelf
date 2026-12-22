import { z } from "zod";

export const SIMULATED_ERROR_STATUSES = [
  400, 401, 403, 404, 429, 500, 502, 503, 504,
] as const;

export type SimulatedErrorStatus = (typeof SIMULATED_ERROR_STATUSES)[number];

export const MAX_SIMULATED_LATENCY_MS = 10_000;
export const MAX_RATE_LIMIT_REQUESTS = 10_000;
export const MAX_RATE_LIMIT_WINDOW_SECONDS = 3_600;

export function isSupportedSimulatedStatus(
  status: number
): status is SimulatedErrorStatus {
  return (SIMULATED_ERROR_STATUSES as readonly number[]).includes(status);
}

export const simulationConfigSchema = z
  .object({
    latencyEnabled: z.boolean(),
    latencyMinMs: z
      .number()
      .int("Minimum latency must be an integer.")
      .min(0, "Minimum latency cannot be negative.")
      .max(
        MAX_SIMULATED_LATENCY_MS,
        `Minimum latency cannot exceed ${MAX_SIMULATED_LATENCY_MS} ms.`
      ),
    latencyMaxMs: z
      .number()
      .int("Maximum latency must be an integer.")
      .min(0, "Maximum latency cannot be negative.")
      .max(
        MAX_SIMULATED_LATENCY_MS,
        `Maximum latency cannot exceed ${MAX_SIMULATED_LATENCY_MS} ms.`
      ),
    randomErrorEnabled: z.boolean(),
    randomErrorProbability: z
      .number()
      .int("Error probability must be an integer percentage.")
      .min(0, "Error probability must be between 0 and 100.")
      .max(100, "Error probability must be between 0 and 100."),
    randomErrorStatus: z
      .number()
      .int()
      .refine(isSupportedSimulatedStatus, {
        message: "Unsupported random error HTTP status code.",
      }),
    customErrorEnabled: z.boolean(),
    customErrorStatus: z
      .number()
      .int()
      .refine(isSupportedSimulatedStatus, {
        message: "Unsupported custom error HTTP status code.",
      }),
    customErrorMessage: z
      .string()
      .trim()
      .min(1, "Custom error message cannot be empty.")
      .max(500, "Custom error message cannot exceed 500 characters."),
    rateLimitEnabled: z.boolean(),
    rateLimitMaxRequests: z
      .number()
      .int("Maximum requests must be an integer.")
      .min(1, "Maximum requests must be at least 1.")
      .max(
        MAX_RATE_LIMIT_REQUESTS,
        `Maximum requests cannot exceed ${MAX_RATE_LIMIT_REQUESTS}.`
      ),
    rateLimitWindowSeconds: z
      .number()
      .int("Time window must be an integer in seconds.")
      .min(1, "Time window must be at least 1 second.")
      .max(
        MAX_RATE_LIMIT_WINDOW_SECONDS,
        `Time window cannot exceed ${MAX_RATE_LIMIT_WINDOW_SECONDS} seconds.`
      ),
  })
  .refine((data) => data.latencyMinMs <= data.latencyMaxMs, {
    message: "Minimum latency cannot exceed maximum latency.",
    path: ["latencyMinMs"],
  });

export type SimulationConfigInput = z.infer<typeof simulationConfigSchema>;

export const DEFAULT_SIMULATION_CONFIG: SimulationConfigInput = {
  latencyEnabled: false,
  latencyMinMs: 200,
  latencyMaxMs: 1000,
  randomErrorEnabled: false,
  randomErrorProbability: 10,
  randomErrorStatus: 500,
  customErrorEnabled: false,
  customErrorStatus: 503,
  customErrorMessage: "Service temporarily unavailable.",
  rateLimitEnabled: false,
  rateLimitMaxRequests: 60,
  rateLimitWindowSeconds: 60,
};
