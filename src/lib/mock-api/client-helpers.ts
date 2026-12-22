import type { GeneratedColumnMetadata } from "@/db/schema/generated-tables"
import type { HttpMethod } from "@/types/devshelf"

const SENSITIVE_HEADER_NAMES = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-devshelf-key",
  "x-auth-token",
])

export interface HeaderEntry {
  id: string
  key: string
  value: string
}

export interface QueryFilterEntry {
  id: string
  column: string
  value: string
}

export interface RequestHistoryItem {
  id: string
  projectId: string
  entityName: string
  method: HttpMethod
  url: string
  statusCode: number
  ok: boolean
  responseTimeMs: number
  timestamp: string
  headers: Array<{ key: string; value: string }>
  body: string
}

export function isSensitiveHeaderName(name: string): boolean {
  return SENSITIVE_HEADER_NAMES.has(name.trim().toLowerCase())
}

export function sanitizeHeadersForHistory(
  headers: HeaderEntry[]
): Array<{ key: string; value: string }> {
  return headers
    .filter((h) => h.key.trim().length > 0 && !isSensitiveHeaderName(h.key))
    .map((h) => ({ key: h.key.trim(), value: h.value }))
}

export function sampleValueForColumn(col: GeneratedColumnMetadata): unknown {
  if (col.defaultValue !== undefined && col.defaultValue !== null) {
    return col.defaultValue
  }
  switch (col.logicalType) {
    case "uuid":
      return "550e8400-e29b-41d4-a716-446655440000"
    case "integer":
      return 1
    case "float":
    case "decimal":
      return 29.99
    case "boolean":
      return true
    case "date":
      return "2026-12-14"
    case "timestamp":
      return new Date().toISOString()
    case "json":
      return { source: "devshelf" }
    case "text":
      return `Sample ${col.name}`
    case "string":
    default:
      if (col.name.includes("email")) return "user@example.com"
      if (col.name.includes("status")) return "active"
      return `sample_${col.name}`
  }
}

export function buildSampleRequestBody(
  columns: GeneratedColumnMetadata[]
): string {
  const payload: Record<string, unknown> = {}
  for (const col of columns) {
    if (col.primaryKey && col.logicalType === "uuid") continue
    if (
      col.defaultValue !== undefined &&
      col.defaultValue !== null &&
      col.logicalType === "timestamp"
    ) {
      continue
    }
    payload[col.name] = sampleValueForColumn(col)
  }
  return JSON.stringify(payload, null, 2)
}

export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return "—"
  if (typeof value === "boolean") return value ? "true" : "false"
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}

export function coerceFormValuesToPayload(
  columns: GeneratedColumnMetadata[],
  rawValues: Record<string, string | boolean>,
  mode: "create" | "edit"
): {
  payload?: Record<string, unknown>
  errors: Record<string, string>
} {
  const payload: Record<string, unknown> = {}
  const errors: Record<string, string> = {}

  for (const col of columns) {
    if (col.primaryKey && (mode === "edit" || col.logicalType === "uuid")) {
      continue
    }

    const raw = rawValues[col.name]

    if (col.logicalType === "boolean") {
      payload[col.name] = Boolean(raw)
      continue
    }

    const strVal = typeof raw === "string" ? raw.trim() : ""
    const hasDefault = col.defaultValue !== undefined && col.defaultValue !== null

    if (strVal === "") {
      if (!col.nullable && !(mode === "create" && hasDefault)) {
        errors[col.name] = `"${col.name}" is required.`
      } else if (mode === "edit" && col.nullable) {
        payload[col.name] = null
      }
      continue
    }

    switch (col.logicalType) {
      case "integer": {
        const n = Number(strVal)
        if (!Number.isInteger(n)) {
          errors[col.name] = `"${col.name}" must be an integer.`
        } else {
          payload[col.name] = n
        }
        break
      }
      case "float":
      case "decimal": {
        const n = Number(strVal)
        if (!Number.isFinite(n)) {
          errors[col.name] = `"${col.name}" must be a valid number.`
        } else {
          payload[col.name] = n
        }
        break
      }
      case "uuid": {
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            strVal
          )
        ) {
          errors[col.name] = `"${col.name}" must be a valid UUID.`
        } else {
          payload[col.name] = strVal
        }
        break
      }
      case "date": {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(strVal)) {
          errors[col.name] = `"${col.name}" must use YYYY-MM-DD format.`
        } else {
          payload[col.name] = strVal
        }
        break
      }
      case "timestamp": {
        const d = new Date(strVal)
        if (Number.isNaN(d.getTime())) {
          errors[col.name] = `"${col.name}" must be a valid timestamp.`
        } else {
          payload[col.name] = d.toISOString()
        }
        break
      }
      case "json": {
        try {
          const parsed = JSON.parse(strVal)
          if (!parsed || typeof parsed !== "object") {
            errors[col.name] = `"${col.name}" must be a JSON object or array.`
          } else {
            payload[col.name] = parsed
          }
        } catch {
          errors[col.name] = `"${col.name}" contains invalid JSON.`
        }
        break
      }
      default:
        payload[col.name] = strVal
        break
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors }
  }
  return { payload, errors: {} }
}
