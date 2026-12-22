import { projectIdSchema } from "@/lib/validation/projects";

const SAFE_IDENT_REGEX = /^[a-z][a-z0-9_]{0,62}$/;
const PG_MAX_IDENT_LEN = 63;

export class UnsafeIdentifierError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeIdentifierError";
  }
}

export function normalizeIdentifier(raw: string, label = "identifier"): string {
  const normalized = raw.trim().toLowerCase();
  if (!SAFE_IDENT_REGEX.test(normalized)) {
    throw new UnsafeIdentifierError(
      `Invalid ${label} "${raw}". Must be lowercase snake_case starting with a letter.`
    );
  }
  return normalized;
}

export function quoteIdent(identifier: string): string {
  if (!SAFE_IDENT_REGEX.test(identifier)) {
    throw new UnsafeIdentifierError(
      `Refusing to quote unsafe SQL identifier "${identifier}".`
    );
  }
  return `"${identifier}"`;
}

export function deriveProjectPrefix(projectId: string): string {
  const validId = projectIdSchema.parse(projectId);
  const compact = validId.replace(/-/g, "").toLowerCase().slice(0, 12);
  return `ds_${compact}`;
}

export function buildProjectTableName(
  projectId: string,
  entityName: string
): string {
  const prefix = deriveProjectPrefix(projectId);
  const safeEntity = normalizeIdentifier(entityName, "entity name");
  const full = `${prefix}_${safeEntity}`.slice(0, PG_MAX_IDENT_LEN);
  return normalizeIdentifier(full, "table name");
}

export function buildProjectJoinTableName(
  projectId: string,
  sourceEntity: string,
  targetEntity: string
): string {
  const prefix = deriveProjectPrefix(projectId);
  const src = normalizeIdentifier(sourceEntity, "source entity");
  const tgt = normalizeIdentifier(targetEntity, "target entity");
  const raw = `${prefix}_${src}_${tgt}`.slice(0, PG_MAX_IDENT_LEN);
  return normalizeIdentifier(raw, "join table name");
}

export function buildIndexName(tableName: string, columnOrSuffix: string): string {
  const safeTable = normalizeIdentifier(tableName, "table name");
  const safeSuffix = normalizeIdentifier(columnOrSuffix, "index suffix");
  const raw = `idx_${safeTable}_${safeSuffix}`.slice(0, PG_MAX_IDENT_LEN);
  return normalizeIdentifier(raw, "index name");
}
