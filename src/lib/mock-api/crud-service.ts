import { DatabaseNotConfiguredError, getPgClient } from "@/db";
import { quoteIdent } from "@/lib/db-gen/identifiers";
import { MockApiError, type ResolvedMockEntity } from "@/lib/mock-api/resolver";
import type { ParsedCollectionQuery } from "@/lib/mock-api/validation";

function serializeParamValue(logicalType: string, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (logicalType === "json") {
    return JSON.stringify(value);
  }
  return value;
}

function mapPgError(error: unknown, operation: "read" | "write" | "delete"): never {
  if (error instanceof MockApiError || error instanceof DatabaseNotConfiguredError) {
    throw error;
  }

  if (error && typeof error === "object") {
    const code = (error as { code?: unknown }).code;
    if (code === "23505") {
      throw new MockApiError(
        409,
        "UNIQUE_CONFLICT",
        "A record with this unique value already exists."
      );
    }
    if (code === "23503") {
      if (operation === "delete") {
        throw new MockApiError(
          409,
          "FOREIGN_KEY_CONFLICT",
          "Cannot delete record because it is referenced by another entity."
        );
      }
      throw new MockApiError(
        422,
        "FOREIGN_KEY_VIOLATION",
        "Referenced foreign-key record does not exist."
      );
    }
    if (code === "23502") {
      throw new MockApiError(
        422,
        "NOT_NULL_VIOLATION",
        "A required field cannot be null."
      );
    }
    if (code === "22P02") {
      throw new MockApiError(
        400,
        "INVALID_VALUE_SYNTAX",
        "One or more field values have an invalid format."
      );
    }
  }

  throw error;
}

export async function listMockRecords(
  entity: ResolvedMockEntity,
  query: ParsedCollectionQuery
): Promise<{
  rows: Record<string, unknown>[];
  total: number;
}> {
  const client = getPgClient();
  const tableIdent = quoteIdent(entity.tableName);
  const sortIdent = quoteIdent(query.sortBy);
  const sortDir = query.sortOrder === "desc" ? "DESC" : "ASC";

  const whereClauses: string[] = [];
  const filterParams: unknown[] = [];

  query.filters.forEach((filter, idx) => {
    const paramIndex = idx + 1;
    whereClauses.push(`${quoteIdent(filter.column.name)} = $${paramIndex}`);
    filterParams.push(
      serializeParamValue(filter.column.logicalType, filter.value)
    );
  });

  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const countQuery = `SELECT COUNT(*)::int AS total FROM ${tableIdent} ${whereSql}`;
  const limitParamIdx = filterParams.length + 1;
  const offsetParamIdx = filterParams.length + 2;
  const dataQuery = `SELECT * FROM ${tableIdent} ${whereSql} ORDER BY ${sortIdent} ${sortDir} LIMIT $${limitParamIdx} OFFSET $${offsetParamIdx}`;

  try {
    const countRows = await client.unsafe(countQuery, filterParams as never[]);
    const total = Number((countRows[0] as { total?: number } | undefined)?.total ?? 0);

    const rows = await client.unsafe(
      dataQuery,
      [...filterParams, query.limit, query.offset] as never[]
    );

    return {
      rows: rows as unknown as Record<string, unknown>[],
      total,
    };
  } catch (error) {
    mapPgError(error, "read");
  }
}

export async function getMockRecordById(
  entity: ResolvedMockEntity,
  recordId: string | number
): Promise<Record<string, unknown>> {
  const client = getPgClient();
  const tableIdent = quoteIdent(entity.tableName);
  const pkIdent = quoteIdent(entity.primaryKeyColumn.name);

  try {
    const rows = await client.unsafe(
      `SELECT * FROM ${tableIdent} WHERE ${pkIdent} = $1 LIMIT 1`,
      [recordId] as never[]
    );
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      throw new MockApiError(
        404,
        "RECORD_NOT_FOUND",
        `Record "${recordId}" was not found in "${entity.entityName}".`
      );
    }
    return row;
  } catch (error) {
    mapPgError(error, "read");
  }
}

export async function createMockRecord(
  entity: ResolvedMockEntity,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const client = getPgClient();
  const tableIdent = quoteIdent(entity.tableName);

  const keys = Object.keys(payload);
  const colIdents: string[] = [];
  const placeholders: string[] = [];
  const values: unknown[] = [];

  keys.forEach((key, idx) => {
    const col = entity.columnsByName.get(key);
    if (!col) return;
    colIdents.push(quoteIdent(col.name));
    placeholders.push(
      col.logicalType === "json" ? `$${idx + 1}::jsonb` : `$${idx + 1}`
    );
    values.push(serializeParamValue(col.logicalType, payload[key]));
  });

  const insertSql =
    colIdents.length > 0
      ? `INSERT INTO ${tableIdent} (${colIdents.join(", ")}) VALUES (${placeholders.join(", ")}) RETURNING *`
      : `INSERT INTO ${tableIdent} DEFAULT VALUES RETURNING *`;

  try {
    const rows = await client.unsafe(insertSql, values as never[]);
    return rows[0] as unknown as Record<string, unknown>;
  } catch (error) {
    mapPgError(error, "write");
  }
}

export async function updateMockRecord(
  entity: ResolvedMockEntity,
  recordId: string | number,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const client = getPgClient();
  const tableIdent = quoteIdent(entity.tableName);
  const pkIdent = quoteIdent(entity.primaryKeyColumn.name);

  const keys = Object.keys(payload);
  const setClauses: string[] = [];
  const values: unknown[] = [];

  keys.forEach((key) => {
    const col = entity.columnsByName.get(key);
    if (!col || col.primaryKey) return;
    values.push(serializeParamValue(col.logicalType, payload[key]));
    const paramIndex = values.length;
    setClauses.push(
      col.logicalType === "json"
        ? `${quoteIdent(col.name)} = $${paramIndex}::jsonb`
        : `${quoteIdent(col.name)} = $${paramIndex}`
    );
  });

  if (setClauses.length === 0) {
    throw new MockApiError(
      400,
      "EMPTY_UPDATE",
      "No updatable fields were provided."
    );
  }

  values.push(recordId);
  const idParamIndex = values.length;

  const updateSql = `UPDATE ${tableIdent} SET ${setClauses.join(", ")} WHERE ${pkIdent} = $${idParamIndex} RETURNING *`;

  try {
    const rows = await client.unsafe(updateSql, values as never[]);
    const updated = rows[0] as Record<string, unknown> | undefined;
    if (!updated) {
      throw new MockApiError(
        404,
        "RECORD_NOT_FOUND",
        `Record "${recordId}" was not found in "${entity.entityName}".`
      );
    }
    return updated;
  } catch (error) {
    mapPgError(error, "write");
  }
}

export async function deleteMockRecord(
  entity: ResolvedMockEntity,
  recordId: string | number
): Promise<{ deleted: true; id: string | number }> {
  const client = getPgClient();
  const tableIdent = quoteIdent(entity.tableName);
  const pkIdent = quoteIdent(entity.primaryKeyColumn.name);

  try {
    const rows = await client.unsafe(
      `DELETE FROM ${tableIdent} WHERE ${pkIdent} = $1 RETURNING ${pkIdent}`,
      [recordId] as never[]
    );
    if (!rows[0]) {
      throw new MockApiError(
        404,
        "RECORD_NOT_FOUND",
        `Record "${recordId}" was not found in "${entity.entityName}".`
      );
    }
    return { deleted: true, id: recordId };
  } catch (error) {
    mapPgError(error, "delete");
  }
}
