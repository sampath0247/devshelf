import type { GeneratedTableMetadata } from "@/db/schema/generated-tables"
import type { GeneratedSchemaSpec } from "@/lib/validation/schema-definition"

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

export interface Project {
  id: string
  name: string
  description: string
  projectKey: string
  createdAt: string
  updatedAt: string
}

export interface SavedSchemaDefinition {
  id: string
  projectId: string
  schemaName: string
  prompt: string
  schemaJson: GeneratedSchemaSpec
  version: number
  createdAt: string
  updatedAt: string
}

export interface GeneratedTableRecord {
  id: string
  projectId: string
  schemaDefinitionId: string
  schemaVersion: number
  entityName: string
  tableName: string
  isJoinTable: boolean
  status: string
  structureJson: GeneratedTableMetadata
  createdAt: string
  updatedAt: string
}

export interface GeneratedDatabaseSummary {
  projectId: string
  generated: boolean
  schemaVersion: number | null
  schemaDefinitionId: string | null
  tables: GeneratedTableRecord[]
}

export interface CustomerRecord {
  id: string
  name: string
  email: string
  company: string
  plan: "Starter" | "Pro" | "Enterprise"
  status: "active" | "trial" | "inactive"
  createdAt: string
}

export interface ProductRecord {
  id: string
  sku: string
  name: string
  category: string
  price: number
  stock: number
  status: "in_stock" | "low_stock" | "out_of_stock"
}

export interface PlaygroundPreset {
  id: string
  label: string
  method: HttpMethod
  endpoint: string
  requestBody: string
  statusCode: number
  statusText: string
  responseTimeMs: number
  responseBody: string
}
