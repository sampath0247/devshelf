"use client"

import * as React from "react"
import Link from "next/link"
import { Check, Copy, Database, KeyRound, Sparkles } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { useToast } from "@/components/shared/toast-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { GeneratedColumnMetadata } from "@/db/schema/generated-tables"
import type { GeneratedDatabaseSummary } from "@/types/devshelf"

function sampleValueForColumn(col: GeneratedColumnMetadata): unknown {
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
      return "2026-12-14T10:30:00Z"
    case "json":
      return { source: "devshelf" }
    case "text":
      return `Sample ${col.name} text`
    case "string":
    default:
      if (col.name.includes("email")) return "user@example.com"
      if (col.name.includes("status")) return "active"
      return `sample_${col.name}`
  }
}

function buildExampleRequestBody(columns: GeneratedColumnMetadata[]): string {
  const payload: Record<string, unknown> = {}
  for (const col of columns) {
    if (col.primaryKey && col.logicalType === "uuid") continue
    if (col.defaultValue !== undefined && col.defaultValue !== null && col.logicalType === "timestamp") {
      continue
    }
    payload[col.name] = sampleValueForColumn(col)
  }
  return JSON.stringify(payload, null, 2)
}

function buildExampleRecord(columns: GeneratedColumnMetadata[]): Record<string, unknown> {
  const record: Record<string, unknown> = {}
  for (const col of columns) {
    record[col.name] = sampleValueForColumn(col)
  }
  return record
}

export function ApiDocsViewer({
  projectId,
  database,
}: {
  projectId: string
  database: GeneratedDatabaseSummary
}) {
  const { toast } = useToast()
  const [selectedEntityName, setSelectedEntityName] = React.useState<string>(
    database.tables[0]?.entityName ?? ""
  )
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null)

  const activeTable =
    database.tables.find((t) => t.entityName === selectedEntityName) ??
    database.tables[0] ??
    null

  const basePath = `/api/mock/${projectId}`

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      toast({ title: "Copied to clipboard", variant: "success" })
      window.setTimeout(() => setCopiedKey(null), 1500)
    } catch {
      toast({ title: "Could not copy to clipboard", variant: "error" })
    }
  }

  if (!database.generated || database.tables.length === 0 || !activeTable) {
    return (
      <EmptyState
        icon={Database}
        title="No generated API endpoints yet"
        description="Generate a schema and create its PostgreSQL tables first to expose live REST endpoints and API documentation."
        action={
          <Link href="/generator">
            <Button type="button">
              <Sparkles className="size-4" />
              Open Schema Generator
            </Button>
          </Link>
        }
      />
    )
  }

  const columns = activeTable.structureJson.columns
  const pkCol = columns.find((c) => c.primaryKey)?.name ?? "id"
  const entityBasePath = `${basePath}/${activeTable.entityName}`
  const entityRecordPath = `${entityBasePath}/:${pkCol}`

  const endpoints = [
    {
      method: "GET",
      variant: "info" as const,
      path: entityBasePath,
      summary: `List ${activeTable.entityName} records (supports pagination, sorting, filtering)`,
    },
    {
      method: "GET",
      variant: "info" as const,
      path: entityRecordPath,
      summary: `Retrieve a single ${activeTable.entityName} record by ${pkCol}`,
    },
    {
      method: "POST",
      variant: "success" as const,
      path: entityBasePath,
      summary: `Create a new ${activeTable.entityName} record`,
    },
    {
      method: "PUT",
      variant: "warning" as const,
      path: entityRecordPath,
      summary: `Replace/update an existing ${activeTable.entityName} record`,
    },
    {
      method: "PATCH",
      variant: "secondary" as const,
      path: entityRecordPath,
      summary: `Partially update permitted fields on ${activeTable.entityName}`,
    },
    {
      method: "DELETE",
      variant: "destructive" as const,
      path: entityRecordPath,
      summary: `Delete a ${activeTable.entityName} record by ${pkCol}`,
    },
  ]

  const exampleRecord = buildExampleRecord(columns)
  const examplePostBody = buildExampleRequestBody(columns)
  const exampleCollectionResponse = JSON.stringify(
    {
      success: true,
      data: [exampleRecord],
      pagination: { total: 1, limit: 20, offset: 0, hasMore: false },
    },
    null,
    2
  )
  const exampleSingleResponse = JSON.stringify(
    {
      success: true,
      data: exampleRecord,
    },
    null,
    2
  )
  const exampleErrorResponse = JSON.stringify(
    {
      success: false,
      error: "VALIDATION_ERROR",
      message: "Request payload failed validation.",
    },
    null,
    2
  )

  return (
    <div className="space-y-6">
      {/* Base API URL & Access Scope */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Mock REST API Base Path</CardTitle>
              <CardDescription>
                Project-isolated endpoints backed directly by your generated
                PostgreSQL tables (Schema v{database.schemaVersion}).
              </CardDescription>
            </div>
            <Badge variant="success">Live PostgreSQL CRUD</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3.5 py-2.5">
            <code className="font-mono text-xs text-foreground">{basePath}</code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopy("base", basePath)}
            >
              {copiedKey === "base" ? (
                <Check className="size-3.5 text-emerald-600" />
              ) : (
                <Copy className="size-3.5" />
              )}
              Copy Base Path
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Security note: Mock endpoints only resolve tables registered to this
            project in Phase 4 metadata. Internal DevShelf tables and other
            projects&apos; tables are inaccessible.
          </p>
        </CardContent>
      </Card>

      {/* Entity Selector */}
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Generated Entities ({database.tables.length})
        </p>
        <div className="flex flex-wrap gap-2">
          {database.tables.map((table) => {
            const isSelected = table.entityName === activeTable.entityName
            return (
              <Button
                key={table.id}
                type="button"
                variant={isSelected ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedEntityName(table.entityName)}
                className="font-mono"
              >
                {table.entityName}
              </Button>
            )
          })}
        </div>
      </div>

      {/* Endpoints List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="font-mono text-base">
            /{activeTable.entityName} Endpoints
          </CardTitle>
          <CardDescription>
            Backing PostgreSQL table:{" "}
            <code className="font-mono text-xs">{activeTable.tableName}</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {endpoints.map((ep) => {
            const copyId = `${ep.method}-${ep.path}`
            return (
              <div
                key={copyId}
                className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={ep.variant}>{ep.method}</Badge>
                    <code className="truncate font-mono text-xs text-foreground">
                      {ep.path}
                    </code>
                  </div>
                  <p className="text-xs text-muted-foreground">{ep.summary}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleCopy(copyId, ep.path)}
                  className="self-start sm:self-auto"
                >
                  {copiedKey === copyId ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  Copy
                </Button>
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* Fields & Query Parameters */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Fields &amp; Validation</CardTitle>
            <CardDescription>
              Required, optional, and constrained fields for{" "}
              <code className="font-mono text-xs">{activeTable.entityName}</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Field</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Required</TableHead>
                  <TableHead>Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {columns.map((col) => (
                  <TableRow key={col.name}>
                    <TableCell className="font-mono text-xs font-medium">
                      {col.name}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {col.logicalType}
                    </TableCell>
                    <TableCell>
                      {col.primaryKey ? (
                        <Badge variant="info">
                          <KeyRound className="size-3" />
                          PK
                        </Badge>
                      ) : !col.nullable ? (
                        <Badge variant="secondary">Required</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Optional
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {col.unique && !col.primaryKey ? "Unique. " : ""}
                      {col.references
                        ? `FK → ${col.references.entity}.${col.references.column}`
                        : ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Query Parameters</CardTitle>
            <CardDescription>
              Supported on <code className="font-mono text-xs">GET {entityBasePath}</code>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5 rounded-lg border border-border bg-muted/25 p-3">
              <p className="font-mono font-medium text-foreground">
                ?limit=20&amp;offset=0
              </p>
              <p className="text-muted-foreground">
                Pagination (`limit` 1–100, `offset` &gt;= 0).
              </p>
            </div>
            <div className="space-y-1.5 rounded-lg border border-border bg-muted/25 p-3">
              <p className="font-mono font-medium text-foreground">
                ?sortBy={pkCol}&amp;sortOrder=asc
              </p>
              <p className="text-muted-foreground">
                Sort by any column ({columns.map((c) => c.name).join(", ")}).
              </p>
            </div>
            <div className="space-y-1.5 rounded-lg border border-border bg-muted/25 p-3">
              <p className="font-mono font-medium text-foreground">
                ?&lt;column&gt;=&lt;value&gt;
              </p>
              <p className="text-muted-foreground">
                Exact-match filtering on permitted columns.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Request & Response Examples */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Request &amp; Response Examples</CardTitle>
          <CardDescription>
            Dynamically generated examples for{" "}
            <code className="font-mono text-xs">{activeTable.entityName}</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="request">
            <TabsList>
              <TabsTrigger value="request">POST / PATCH Body</TabsTrigger>
              <TabsTrigger value="collection">200 Collection</TabsTrigger>
              <TabsTrigger value="single">200 / 201 Single</TabsTrigger>
              <TabsTrigger value="error">422 Error</TabsTrigger>
            </TabsList>

            <TabsContent value="request" className="pt-2">
              <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-zinc-950 p-4 font-mono text-xs text-zinc-100">
                {examplePostBody}
              </pre>
            </TabsContent>
            <TabsContent value="collection" className="pt-2">
              <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-zinc-950 p-4 font-mono text-xs text-zinc-100">
                {exampleCollectionResponse}
              </pre>
            </TabsContent>
            <TabsContent value="single" className="pt-2">
              <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-zinc-950 p-4 font-mono text-xs text-zinc-100">
                {exampleSingleResponse}
              </pre>
            </TabsContent>
            <TabsContent value="error" className="pt-2">
              <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-zinc-950 p-4 font-mono text-xs text-zinc-100">
                {exampleErrorResponse}
              </pre>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
