import { ZodError } from "zod";
import { getAiProvider } from "@/lib/ai/provider-registry";
import {
  InvalidAiOutputError,
  type AiProvider,
  type AiProviderName,
} from "@/lib/ai/types";
import {
  generatedSchemaSpecSchema,
  type GeneratedSchemaSpec,
} from "@/lib/validation/schema-definition";

export interface GenerateSchemaParams {
  prompt: string;
  projectName: string;
  projectDescription: string;
  schemaName?: string;
}

function buildSystemInstruction(): string {
  return `You are a database schema architect for DevShelf.
Convert the user's natural-language application description into a strict JSON schema specification.

CRITICAL RULES:
- Output ONLY valid JSON matching the required structure. Do NOT wrap in markdown code fences.
- Do NOT output SQL, JavaScript, TypeScript, or executable code.
- Use lowercase snake_case identifiers (a-z, 0-9, _) for all entity names and field names.
- Supported field types ONLY: "string", "text", "integer", "float", "decimal", "boolean", "date", "timestamp", "uuid", "json".
- Every entity MUST have a primaryKey field (usually "id" of type "uuid", required: true, unique: true, primaryKey: true).
- Foreign key fields must set "references": { "entity": "<target_entity>", "field": "<target_field>" } where both target entity and field exist in "entities".
- Every relationship in "relationships" must use type "one-to-one", "one-to-many", or "many-to-many" and reference existing entities and fields.
- If the prompt is ambiguous or incomplete, include helpful items in "warnings" and "clarificationQuestions" rather than inventing unsupported types.

Required JSON shape:
{
  "projectName": "string",
  "description": "string",
  "schemaName": "string",
  "entities": [
    {
      "name": "snake_case_name",
      "description": "string",
      "fields": [
        {
          "name": "snake_case_field",
          "type": "uuid | string | text | integer | float | decimal | boolean | date | timestamp | json",
          "required": true,
          "unique": false,
          "primaryKey": false,
          "defaultValue": "optional string|number|boolean|null",
          "description": "optional string",
          "constraints": { "minLength": 1, "maxLength": 255, "min": 0, "max": 100, "enumValues": ["a", "b"] },
          "references": { "entity": "target_entity", "field": "id" }
        }
      ]
    }
  ],
  "relationships": [
    {
      "name": "optional_label",
      "type": "one-to-one | one-to-many | many-to-many",
      "sourceEntity": "entity_a",
      "sourceField": "id",
      "targetEntity": "entity_b",
      "targetField": "entity_a_id"
    }
  ],
  "warnings": [],
  "clarificationQuestions": []
}`;
}

function stripOptionalCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

export function parseAndValidateAiSchemaOutput(
  rawText: string
): GeneratedSchemaSpec {
  const cleaned = stripOptionalCodeFences(rawText);
  if (!cleaned) {
    throw new InvalidAiOutputError("AI returned an empty response.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new InvalidAiOutputError("AI returned malformed JSON.");
  }

  try {
    return generatedSchemaSpecSchema.parse(parsedJson);
  } catch (error) {
    if (error instanceof ZodError) {
      const details = error.issues.map(
        (issue) =>
          `${issue.path.length > 0 ? issue.path.join(".") : "schema"}: ${issue.message}`
      );
      throw new InvalidAiOutputError(
        "AI output failed schema validation.",
        details
      );
    }
    throw new InvalidAiOutputError("AI output failed schema validation.");
  }
}

export async function generateSchemaFromPrompt(
  params: GenerateSchemaParams,
  provider: AiProvider = getAiProvider()
): Promise<{
  schema: GeneratedSchemaSpec;
  model: string;
  provider: AiProviderName;
}> {
  const systemInstruction = buildSystemInstruction();
  const userPrompt = [
    `Project Name: ${params.projectName}`,
    `Project Description: ${params.projectDescription}`,
    params.schemaName ? `Requested Schema Name: ${params.schemaName}` : null,
    `Application Requirements:\n${params.prompt}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const completion = await provider.generateJson({
    systemInstruction,
    userPrompt,
  });

  const validated = parseAndValidateAiSchemaOutput(completion.text);
  return {
    schema: validated,
    model: completion.model,
    provider: completion.provider,
  };
}
