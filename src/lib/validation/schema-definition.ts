import { z } from "zod";

export const SUPPORTED_DATA_TYPES = [
  "string",
  "text",
  "integer",
  "float",
  "decimal",
  "boolean",
  "date",
  "timestamp",
  "uuid",
  "json",
] as const;

export type SupportedDataType = (typeof SUPPORTED_DATA_TYPES)[number];

export const RELATIONSHIP_TYPES = [
  "one-to-one",
  "one-to-many",
  "many-to-many",
] as const;

export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

const IDENTIFIER_REGEX = /^[a-z][a-z0-9_]{0,62}$/;

export const identifierSchema = z
  .string()
  .trim()
  .regex(
    IDENTIFIER_REGEX,
    "Identifier must be lowercase snake_case starting with a letter (a-z, 0-9, _)."
  );

export const fieldConstraintsSchema = z
  .object({
    minLength: z.number().int().min(0).optional(),
    maxLength: z.number().int().min(1).optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    pattern: z.string().max(200).optional(),
    enumValues: z.array(z.string().min(1)).max(50).optional(),
  })
  .nullish()
  .transform((v) => v ?? undefined);

export const fieldReferenceSchema = z
  .object({
    entity: identifierSchema,
    field: identifierSchema,
  })
  .nullish()
  .transform((v) => v ?? undefined);

export const schemaFieldSchema = z.object({
  name: identifierSchema,
  type: z.enum(SUPPORTED_DATA_TYPES),
  required: z.boolean().default(false),
  unique: z.boolean().default(false),
  primaryKey: z.boolean().default(false),
  defaultValue: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
  description: z.string().trim().max(300).nullish().transform((v) => v ?? undefined),
  constraints: fieldConstraintsSchema,
  references: fieldReferenceSchema,
});

export const schemaEntitySchema = z.object({
  name: identifierSchema,
  description: z.string().trim().min(1, "Entity description is required.").max(500),
  fields: z.array(schemaFieldSchema).min(1, "Each entity must have at least one field."),
});

export const schemaRelationshipSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  type: z.enum(RELATIONSHIP_TYPES),
  sourceEntity: identifierSchema,
  sourceField: identifierSchema,
  targetEntity: identifierSchema,
  targetField: identifierSchema,
  throughEntity: identifierSchema.optional(),
});

export const generatedSchemaSpecSchema = z
  .object({
    projectName: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(1000),
    schemaName: z.string().trim().min(1).max(120),
    entities: z
      .array(schemaEntitySchema)
      .min(1, "At least one entity is required.")
      .max(30, "Schema cannot exceed 30 entities."),
    relationships: z.array(schemaRelationshipSchema).default([]),
    warnings: z.array(z.string().trim().min(1)).default([]),
    clarificationQuestions: z.array(z.string().trim().min(1)).default([]),
  })
  .superRefine((schema, ctx) => {
    const entityMap = new Map<string, Set<string>>();

    schema.entities.forEach((entity, entityIdx) => {
      const entityKey = entity.name.toLowerCase();
      if (entityMap.has(entityKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["entities", entityIdx, "name"],
          message: `Duplicate entity name "${entity.name}".`,
        });
        return;
      }

      const fieldSet = new Set<string>();
      let primaryKeyCount = 0;

      entity.fields.forEach((field, fieldIdx) => {
        const fieldKey = field.name.toLowerCase();
        if (fieldSet.has(fieldKey)) {
          ctx.addIssue({
            code: "custom",
            path: ["entities", entityIdx, "fields", fieldIdx, "name"],
            message: `Duplicate field name "${field.name}" in entity "${entity.name}".`,
          });
        } else {
          fieldSet.add(fieldKey);
        }

        if (field.primaryKey) {
          primaryKeyCount += 1;
        }
      });

      if (primaryKeyCount === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["entities", entityIdx, "fields"],
          message: `Entity "${entity.name}" must define a primary key field.`,
        });
      }

      entityMap.set(entityKey, fieldSet);
    });

    // Validate field-level foreign key references
    schema.entities.forEach((entity, entityIdx) => {
      entity.fields.forEach((field, fieldIdx) => {
        if (!field.references) return;
        const targetFields = entityMap.get(field.references.entity.toLowerCase());
        if (!targetFields) {
          ctx.addIssue({
            code: "custom",
            path: ["entities", entityIdx, "fields", fieldIdx, "references", "entity"],
            message: `Referenced entity "${field.references.entity}" does not exist.`,
          });
          return;
        }
        if (!targetFields.has(field.references.field.toLowerCase())) {
          ctx.addIssue({
            code: "custom",
            path: ["entities", entityIdx, "fields", fieldIdx, "references", "field"],
            message: `Referenced field "${field.references.entity}.${field.references.field}" does not exist.`,
          });
        }
      });
    });

    // Validate relationship references
    schema.relationships.forEach((rel, relIdx) => {
      const sourceFields = entityMap.get(rel.sourceEntity.toLowerCase());
      if (!sourceFields) {
        ctx.addIssue({
          code: "custom",
          path: ["relationships", relIdx, "sourceEntity"],
          message: `Relationship source entity "${rel.sourceEntity}" does not exist.`,
        });
      } else if (!sourceFields.has(rel.sourceField.toLowerCase())) {
        ctx.addIssue({
          code: "custom",
          path: ["relationships", relIdx, "sourceField"],
          message: `Relationship source field "${rel.sourceEntity}.${rel.sourceField}" does not exist.`,
        });
      }

      const targetFields = entityMap.get(rel.targetEntity.toLowerCase());
      if (!targetFields) {
        ctx.addIssue({
          code: "custom",
          path: ["relationships", relIdx, "targetEntity"],
          message: `Relationship target entity "${rel.targetEntity}" does not exist.`,
        });
      } else if (!targetFields.has(rel.targetField.toLowerCase())) {
        ctx.addIssue({
          code: "custom",
          path: ["relationships", relIdx, "targetField"],
          message: `Relationship target field "${rel.targetEntity}.${rel.targetField}" does not exist.`,
        });
      }

      if (rel.throughEntity && !entityMap.has(rel.throughEntity.toLowerCase())) {
        ctx.addIssue({
          code: "custom",
          path: ["relationships", relIdx, "throughEntity"],
          message: `Relationship throughEntity "${rel.throughEntity}" does not exist.`,
        });
      }
    });
  });

export type SchemaField = z.infer<typeof schemaFieldSchema>;
export type SchemaEntity = z.infer<typeof schemaEntitySchema>;
export type SchemaRelationship = z.infer<typeof schemaRelationshipSchema>;
export type GeneratedSchemaSpec = z.infer<typeof generatedSchemaSpecSchema>;

export const generateSchemaRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(10, "Prompt must be at least 10 characters.")
    .max(2000, "Prompt cannot exceed 2000 characters."),
  schemaName: z.string().trim().min(1).max(120).optional(),
});

export const schemaIdSchema = z.string().uuid("Invalid schema ID format.");

export type GenerateSchemaRequestInput = z.infer<typeof generateSchemaRequestSchema>;
