"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  GitFork,
  HelpCircle,
  History,
  KeyRound,
  Plus,
  RefreshCw,
  Sparkles,
  TableProperties,
} from "lucide-react"
import { PageHeading } from "@/components/layout/page-heading"
import { EmptyState } from "@/components/shared/empty-state"
import { useProjects } from "@/components/shared/projects-context"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import type {
  GeneratedDatabaseSummary,
  GeneratedTableRecord,
  SavedSchemaDefinition,
} from "@/types/devshelf"

const SAMPLE_PROMPTS = [
  "Create an e-commerce API with customers, products, orders and order items. Customers can place multiple orders. Each order can contain multiple products.",
  "Build a SaaS billing system with workspaces, subscriptions, invoices, and usage events.",
  "Design a clinic booking API with patients, doctors, appointments, and treatment notes.",
]

function formatTimestamp(isoString: string): string {
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return isoString
  return d.toISOString().replace("T", " ").slice(0, 16)
}

export default function SchemaGeneratorPage() {
  const { projects, isLoading: projectsLoading, setCreateDialogOpen } =
    useProjects()
  const { toast } = useToast()

  const [selectedProjectId, setSelectedProjectId] = React.useState<string>("")
  const [schemaName, setSchemaName] = React.useState("")
  const [prompt, setPrompt] = React.useState("")
  const [promptError, setPromptError] = React.useState<string | null>(null)
  const [apiError, setApiError] = React.useState<string | null>(null)
  const [apiErrorDetails, setApiErrorDetails] = React.useState<string[]>([])
  const [isGenerating, setIsGenerating] = React.useState(false)

  const [savedSchemas, setSavedSchemas] = React.useState<
    SavedSchemaDefinition[]
  >([])
  const [schemasLoading, setSchemasLoading] = React.useState(false)
  const [activeSchema, setActiveSchema] =
    React.useState<SavedSchemaDefinition | null>(null)

  // Phase 4: Database table generation state
  const [confirmDbOpen, setConfirmDbOpen] = React.useState(false)
  const [isGeneratingDb, setIsGeneratingDb] = React.useState(false)
  const [dbGenError, setDbGenError] = React.useState<string | null>(null)
  const [generatedDb, setGeneratedDb] =
    React.useState<GeneratedDatabaseSummary | null>(null)

  const effectiveProjectId =
    selectedProjectId && projects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : projects[0]?.id ?? ""

  React.useEffect(() => {
    if (!effectiveProjectId) {
      return
    }

    let cancelled = false

    async function loadProjectSchemasAndDb() {
      setSchemasLoading(true)
      setDbGenError(null)
      try {
        const [schemasRes, dbRes] = await Promise.all([
          fetch(`/api/projects/${effectiveProjectId}/schemas`, {
            cache: "no-store",
          }),
          fetch(`/api/projects/${effectiveProjectId}/database`, {
            cache: "no-store",
          }),
        ])
        if (cancelled) return

        if (schemasRes.ok) {
          const payload = (await schemasRes.json()) as {
            data: SavedSchemaDefinition[]
          }
          const list = Array.isArray(payload.data) ? payload.data : []
          setSavedSchemas(list)
          setActiveSchema(list[0] ?? null)
        } else {
          setSavedSchemas([])
          setActiveSchema(null)
        }

        if (dbRes.ok) {
          const dbPayload = (await dbRes.json()) as {
            data: GeneratedDatabaseSummary
          }
          setGeneratedDb(dbPayload.data ?? null)
        } else {
          setGeneratedDb(null)
        }
      } catch {
        if (!cancelled) {
          setSavedSchemas([])
          setActiveSchema(null)
          setGeneratedDb(null)
        }
      } finally {
        if (!cancelled) {
          setIsGenerating(false)
          setSchemasLoading(false)
        }
      }
    }

    void loadProjectSchemasAndDb()
    return () => {
      cancelled = true
    }
  }, [effectiveProjectId])

  const handleSelectSavedSchema = async (schemaId: string) => {
    if (!effectiveProjectId) return
    try {
      const res = await fetch(
        `/api/projects/${effectiveProjectId}/schemas/${schemaId}`,
        { cache: "no-store" }
      )
      if (!res.ok) return
      const payload = (await res.json()) as { data: SavedSchemaDefinition }
      setActiveSchema(payload.data)
      setPrompt(payload.data.prompt)
      setDbGenError(null)
    } catch {
      toast({
        title: "Could not load schema",
        description: "Failed to fetch the selected schema version.",
        variant: "error",
      })
    }
  }

  const runGeneration = async (promptToUse: string) => {
    if (!effectiveProjectId) {
      setApiError("Select or create a project first.")
      return
    }

    if (promptToUse.trim().length < 10) {
      setPromptError("Please enter a prompt of at least 10 characters.")
      toast({
        title: "Prompt too short",
        description: "Describe your entities and relationships (min 10 chars).",
        variant: "error",
      })
      return
    }

    if (promptToUse.trim().length > 2000) {
      setPromptError("Prompt cannot exceed 2000 characters.")
      return
    }

    setPromptError(null)
    setApiError(null)
    setApiErrorDetails([])
    setIsGenerating(true)

    try {
      const res = await fetch(
        `/api/projects/${effectiveProjectId}/generate-schema`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: promptToUse.trim(),
            ...(schemaName.trim() ? { schemaName: schemaName.trim() } : {}),
          }),
        }
      )

      const payload = (await res.json()) as {
        data?: SavedSchemaDefinition
        error?: string
        details?: string[] | Record<string, string[]>
      }

      if (!res.ok || !payload.data) {
        const message = payload.error ?? "Failed to generate schema."
        const detailsList = Array.isArray(payload.details)
          ? payload.details
          : payload.details
            ? Object.values(payload.details).flat()
            : []
        setApiError(message)
        setApiErrorDetails(detailsList)
        toast({
          title: "Schema generation failed",
          description: message,
          variant: "error",
        })
        return
      }

      const createdSchema = payload.data
      setSavedSchemas((prev) => [createdSchema, ...prev])
      setActiveSchema(createdSchema)
      setDbGenError(null)
      toast({
        title: `Schema v${createdSchema.version} generated`,
        description: `Saved "${createdSchema.schemaName}" to PostgreSQL.`,
        variant: "success",
      })
    } catch {
      setApiError("Network error while contacting the schema generator API.")
      toast({
        title: "Request failed",
        description: "Unable to reach the schema generator endpoint.",
        variant: "error",
      })
    } finally {
      setIsGenerating(false)
    }
  }

  const handleGenerateDatabase = async () => {
    if (!effectiveProjectId || !activeSchema) return
    setIsGeneratingDb(true)
    setDbGenError(null)

    try {
      const res = await fetch(
        `/api/projects/${effectiveProjectId}/schemas/${activeSchema.id}/generate-database`,
        { method: "POST" }
      )

      const payload = (await res.json()) as {
        data?: {
          projectId: string
          schemaDefinitionId: string
          schemaVersion: number
          tables: GeneratedTableRecord[]
        }
        error?: string
      }

      if (!res.ok || !payload.data) {
        const message = payload.error ?? "Failed to generate database tables."
        setDbGenError(message)
        toast({
          title: "Database generation blocked",
          description: message,
          variant: "error",
        })
        return
      }

      setGeneratedDb({
        projectId: payload.data.projectId,
        generated: true,
        schemaVersion: payload.data.schemaVersion,
        schemaDefinitionId: payload.data.schemaDefinitionId,
        tables: payload.data.tables,
      })

      setConfirmDbOpen(false)
      toast({
        title: "PostgreSQL tables created",
        description: `Created ${payload.data.tables.length} table(s) for schema v${payload.data.schemaVersion}.`,
        variant: "success",
      })
    } catch {
      const message = "Network error while generating PostgreSQL tables."
      setDbGenError(message)
      toast({
        title: "Database generation failed",
        description: message,
        variant: "error",
      })
    } finally {
      setIsGeneratingDb(false)
    }
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    void runGeneration(prompt)
  }

  const spec = activeSchema?.schemaJson
  const isCurrentSchemaGenerated =
    Boolean(activeSchema) &&
    generatedDb?.generated === true &&
    generatedDb.schemaDefinitionId === activeSchema?.id

  return (
    <div className="space-y-6">
      <PageHeading
        title="Schema Generator"
        description="Describe your application in plain English to generate, validate, and materialize PostgreSQL tables."
        actions={
          activeSchema ? (
            <Badge variant="success">
              v{activeSchema.version} · {activeSchema.schemaName}
            </Badge>
          ) : (
            <Badge variant="outline">AI + Zod</Badge>
          )
        }
      />

      {projectsLoading ? (
        <Card>
          <CardContent className="flex h-48 items-center justify-center">
            <Spinner size="lg" label="Loading projects..." />
          </CardContent>
        </Card>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Create a project first"
          description="Generated schemas belong to a project. Create a PostgreSQL-backed project before generating a schema."
          action={
            <Button type="button" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="size-4" />
              Create Project
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Project Selector, Prompt & History */}
          <div className="space-y-6 lg:col-span-5">
            <Card>
              <CardHeader>
                <CardTitle>Schema Specification Prompt</CardTitle>
                <CardDescription>
                  Select a target project and describe your entities, fields,
                  and relationships.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Target Project</Label>
                    <Select
                      value={effectiveProjectId}
                      onValueChange={(value) => {
                        if (value) setSelectedProjectId(value)
                      }}
                    >
                      <SelectTrigger aria-label="Target project">
                        <SelectValue>
                          {(value: string | null) =>
                            projects.find((p) => p.id === value)?.name ??
                            "Select a project"
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {projects.map((project) => (
                          <SelectItem key={project.id} value={project.id}>
                            {project.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="schema-name">
                      Schema Name{" "}
                      <span className="font-normal text-muted-foreground">
                        (optional)
                      </span>
                    </Label>
                    <Input
                      id="schema-name"
                      placeholder="e.g. ecommerce_core_v1"
                      value={schemaName}
                      disabled={isGenerating}
                      onChange={(e) => setSchemaName(e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="schema-prompt">
                        Natural-language prompt
                      </Label>
                      <span className="text-xs text-muted-foreground">
                        {prompt.length}/2000
                      </span>
                    </div>
                    <Textarea
                      id="schema-prompt"
                      rows={6}
                      value={prompt}
                      disabled={isGenerating}
                      onChange={(e) => {
                        setPrompt(e.target.value)
                        if (promptError) setPromptError(null)
                      }}
                      aria-invalid={Boolean(promptError)}
                      placeholder="Create an e-commerce API with customers, products, orders and order items. Customers can place multiple orders. Each order can contain multiple products."
                      className="min-h-36 resize-y"
                    />
                    {promptError ? (
                      <p className="text-xs text-destructive">{promptError}</p>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Example prompts
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {SAMPLE_PROMPTS.map((example) => (
                        <button
                          key={example}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => {
                            setPrompt(example)
                            setPromptError(null)
                          }}
                          className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                        >
                          {example}
                        </button>
                      ))}
                    </div>
                  </div>

                  {apiError ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                        <div className="space-y-1">
                          <p className="font-medium">{apiError}</p>
                          {apiErrorDetails.length > 0 ? (
                            <ul className="list-disc pl-4 text-[11px] text-red-700">
                              {apiErrorDetails.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      disabled={isGenerating}
                      className="flex-1"
                    >
                      {isGenerating ? (
                        <Spinner size="sm" className="text-primary-foreground" />
                      ) : (
                        <Sparkles className="size-4" />
                      )}
                      {isGenerating ? "Generating Schema..." : "Generate Schema"}
                    </Button>

                    {activeSchema ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isGenerating}
                        onClick={() =>
                          void runGeneration(prompt || activeSchema.prompt)
                        }
                        title="Regenerate new schema version"
                      >
                        <RefreshCw className="size-4" />
                        Regenerate
                      </Button>
                    ) : null}
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Saved Schema Versions */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <History className="size-4 text-muted-foreground" />
                    Saved Schema Versions
                  </CardTitle>
                  <Badge variant="secondary">{savedSchemas.length}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                {schemasLoading ? (
                  <div className="flex h-20 items-center justify-center">
                    <Spinner size="sm" label="Loading saved schemas..." />
                  </div>
                ) : savedSchemas.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No saved schemas for this project yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {savedSchemas.map((item) => {
                      const isSelected = activeSchema?.id === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleSelectSavedSchema(item.id)}
                          className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                            isSelected
                              ? "border-primary bg-muted/60 text-foreground"
                              : "border-border bg-background text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {item.schemaName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatTimestamp(item.createdAt)} ·{" "}
                              {item.schemaJson.entities.length} entities
                            </p>
                          </div>
                          <Badge variant={isSelected ? "default" : "outline"}>
                            v{item.version}
                          </Badge>
                        </button>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Generated Schema Viewer & Database Generation */}
          <Card className="flex flex-col lg:col-span-7">
            <CardHeader className="border-b border-border/70 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Schema Viewer</CardTitle>
                  <CardDescription>
                    Review the validated specification, then generate real
                    PostgreSQL tables.
                  </CardDescription>
                </div>
                {spec ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">
                      {spec.entities.length} entities
                    </Badge>
                    <Badge variant="outline">
                      {spec.relationships.length} relationships
                    </Badge>
                    {isCurrentSchemaGenerated ? (
                      <Link href="/data">
                        <Button variant="outline" size="sm">
                          <CheckCircle2 className="size-3.5 text-emerald-600" />
                          View Database
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isGeneratingDb}
                        onClick={() => {
                          setDbGenError(null)
                          setConfirmDbOpen(true)
                        }}
                      >
                        <Database className="size-3.5" />
                        Generate Database
                      </Button>
                    )}
                  </div>
                ) : null}
              </div>
            </CardHeader>

            <CardContent className="flex-1 pt-5">
              {isGenerating ? (
                <div className="flex h-80 flex-col items-center justify-center gap-3 text-center">
                  <Spinner size="lg" />
                  <p className="text-sm font-medium text-foreground">
                    Generating and validating schema...
                  </p>
                  <p className="max-w-xs text-xs text-muted-foreground">
                    Validating entity identifiers, data types, and relationship
                    references.
                  </p>
                </div>
              ) : !spec ? (
                <div className="flex h-80 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-6 text-center">
                  <TableProperties className="size-8 text-muted-foreground/70" />
                  <h3 className="mt-3 text-sm font-semibold text-foreground">
                    No schema selected or generated yet
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Enter a natural-language prompt and click{" "}
                    <span className="font-medium text-foreground">
                      Generate Schema
                    </span>{" "}
                    to create and persist a structured schema definition.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Database Generation Status Banner */}
                  {dbGenError ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                        <div>
                          <p className="font-medium">
                            Database generation notice
                          </p>
                          <p className="mt-0.5">{dbGenError}</p>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {generatedDb?.generated ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-medium">
                          <CheckCircle2 className="size-4 text-emerald-700" />
                          PostgreSQL tables generated from schema v
                          {generatedDb.schemaVersion}
                        </div>
                        <Link
                          href="/data"
                          className="font-medium text-emerald-800 underline underline-offset-2"
                        >
                          Open Database Explorer →
                        </Link>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {generatedDb.tables.map((t) => (
                          <Badge
                            key={t.id}
                            variant="outline"
                            className="bg-white font-mono text-[11px]"
                          >
                            {t.tableName}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Warnings & Clarification Questions */}
                  {spec.warnings.length > 0 ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                      <div className="flex items-center gap-1.5 font-medium">
                        <AlertTriangle className="size-4 text-amber-700" />
                        Validation Warnings
                      </div>
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                        {spec.warnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {spec.clarificationQuestions.length > 0 ? (
                    <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-900">
                      <div className="flex items-center gap-1.5 font-medium">
                        <HelpCircle className="size-4 text-sky-700" />
                        Clarification Questions
                      </div>
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                        {spec.clarificationQuestions.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <Tabs defaultValue="entities">
                    <TabsList>
                      <TabsTrigger value="entities">
                        <TableProperties className="size-3.5" />
                        Entities ({spec.entities.length})
                      </TabsTrigger>
                      <TabsTrigger value="relationships">
                        <GitFork className="size-3.5" />
                        Relationships ({spec.relationships.length})
                      </TabsTrigger>
                      <TabsTrigger value="json">
                        <Code2 className="size-3.5" />
                        JSON Spec
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="entities" className="space-y-3 pt-2">
                      {spec.entities.map((entity) => (
                        <div
                          key={entity.name}
                          className="rounded-lg border border-border bg-card p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h3 className="font-mono text-sm font-semibold text-foreground">
                                {entity.name}
                              </h3>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {entity.description}
                              </p>
                            </div>
                            <Badge variant="secondary">
                              {entity.fields.length} fields
                            </Badge>
                          </div>

                          <div className="mt-3 divide-y divide-border/70 rounded-md border border-border/70 bg-muted/20">
                            {entity.fields.map((field) => (
                              <div
                                key={field.name}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-medium text-foreground">
                                    {field.name}
                                  </span>
                                  <Badge variant="outline" className="font-mono">
                                    {field.type}
                                  </Badge>
                                  {field.primaryKey ? (
                                    <Badge variant="info">
                                      <KeyRound className="size-3" />
                                      PK
                                    </Badge>
                                  ) : null}
                                  {field.required ? (
                                    <Badge variant="secondary">required</Badge>
                                  ) : (
                                    <span className="text-[11px] text-muted-foreground">
                                      optional
                                    </span>
                                  )}
                                  {field.unique ? (
                                    <Badge variant="outline">unique</Badge>
                                  ) : null}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                  {field.references ? (
                                    <span className="font-mono text-sky-700">
                                      FK → {field.references.entity}.
                                      {field.references.field}
                                    </span>
                                  ) : null}
                                  {field.defaultValue !== undefined ? (
                                    <span className="font-mono">
                                      default: {String(field.defaultValue)}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </TabsContent>

                    <TabsContent value="relationships" className="space-y-2.5 pt-2">
                      {spec.relationships.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                          No explicit relationships defined in this schema.
                        </div>
                      ) : (
                        spec.relationships.map((rel, idx) => (
                          <div
                            key={`${rel.sourceEntity}-${rel.targetEntity}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-4 py-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2 font-mono">
                              <span className="font-semibold text-foreground">
                                {rel.sourceEntity}.{rel.sourceField}
                              </span>
                              <ArrowRight className="size-3.5 text-muted-foreground" />
                              <span className="font-semibold text-foreground">
                                {rel.targetEntity}.{rel.targetField}
                              </span>
                              {rel.throughEntity ? (
                                <span className="text-muted-foreground">
                                  (via {rel.throughEntity})
                                </span>
                              ) : null}
                            </div>
                            <Badge variant="info">{rel.type}</Badge>
                          </div>
                        ))
                      )}
                    </TabsContent>

                    <TabsContent value="json" className="pt-2">
                      <pre className="max-h-[480px] overflow-auto rounded-lg border border-border bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100">
                        {JSON.stringify(spec, null, 2)}
                      </pre>
                    </TabsContent>
                  </Tabs>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Confirmation Dialog for Generate Database */}
      <Dialog
        open={confirmDbOpen}
        onOpenChange={(open) => {
          if (!isGeneratingDb) setConfirmDbOpen(open)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Generate PostgreSQL Tables</DialogTitle>
            <DialogDescription>
              Create project-isolated PostgreSQL tables for schema{" "}
              <span className="font-medium text-foreground">
                {activeSchema?.schemaName} (v{activeSchema?.version})
              </span>
              . Tables are prefixed with your project&apos;s unique identifier
              and generated inside an atomic transaction.
            </DialogDescription>
          </DialogHeader>

          {spec ? (
            <div className="mt-3 space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <p className="font-medium text-foreground">
                Entities to materialize ({spec.entities.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {spec.entities.map((e) => (
                  <Badge key={e.name} variant="outline" className="font-mono">
                    {e.name}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isGeneratingDb}
              onClick={() => setConfirmDbOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isGeneratingDb}
              onClick={() => void handleGenerateDatabase()}
            >
              {isGeneratingDb ? (
                <Spinner size="sm" className="text-primary-foreground" />
              ) : (
                <Database className="size-4" />
              )}
              {isGeneratingDb ? "Creating Tables..." : "Confirm & Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
