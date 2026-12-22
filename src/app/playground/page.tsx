"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Database,
  Eraser,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react"
import { PageHeading } from "@/components/layout/page-heading"
import { RequestHistoryPanel } from "@/components/playground/request-history"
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
import {
  buildSampleRequestBody,
  sanitizeHeadersForHistory,
  type HeaderEntry,
  type QueryFilterEntry,
  type RequestHistoryItem,
} from "@/lib/mock-api/client-helpers"
import type { SimulationConfigInput } from "@/lib/validation/simulation"
import type { GeneratedDatabaseSummary, HttpMethod } from "@/types/devshelf"

const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"]
const MAX_HISTORY_ITEMS = 25

interface ResponseState {
  statusCode: number
  statusText: string
  ok: boolean
  responseTimeMs: number
  body: string
  headers: Array<{ key: string; value: string }>
  simulated: boolean
  simulationType: string | null
  simulatedLatencyMs: string | null
  rateLimitRemaining: string | null
  rateLimitLimit: string | null
  retryAfter: string | null
  networkError?: string
}

function getHistoryStorageKey(projectId: string) {
  return `devshelf_playground_history_${projectId}`
}

function loadHistoryFromStorage(projectId: string): RequestHistoryItem[] {
  if (typeof window === "undefined" || !projectId) return []
  try {
    const raw = window.localStorage.getItem(getHistoryStorageKey(projectId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as RequestHistoryItem[]) : []
  } catch {
    return []
  }
}

export default function ApiPlaygroundPage() {
  const { projects, isLoading: projectsLoading, setCreateDialogOpen } =
    useProjects()
  const { toast } = useToast()

  const [selectedProjectId, setSelectedProjectId] = React.useState("")
  const [database, setDatabase] =
    React.useState<GeneratedDatabaseSummary | null>(null)
  const [simConfig, setSimConfig] =
    React.useState<SimulationConfigInput | null>(null)
  const [dbLoading, setDbLoading] = React.useState(false)

  const [selectedEntityName, setSelectedEntityName] = React.useState("")
  const [endpointMode, setEndpointMode] = React.useState<"collection" | "single">(
    "collection"
  )
  const [method, setMethod] = React.useState<HttpMethod>("GET")
  const [recordId, setRecordId] = React.useState("")
  const [customUrlOverride, setCustomUrlOverride] = React.useState<string | null>(
    null
  )

  const [headers, setHeaders] = React.useState<HeaderEntry[]>([
    { id: "h-1", key: "Content-Type", value: "application/json" },
    { id: "h-2", key: "Accept", value: "application/json" },
  ])
  const [limit, setLimit] = React.useState("20")
  const [offset, setOffset] = React.useState("0")
  const [sortBy, setSortBy] = React.useState("")
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("asc")
  const [filters, setFilters] = React.useState<QueryFilterEntry[]>([])

  const [requestBody, setRequestBody] = React.useState("")
  const [bodyError, setBodyError] = React.useState<string | null>(null)
  const [urlError, setUrlError] = React.useState<string | null>(null)

  const [isSending, setIsSending] = React.useState(false)
  const [response, setResponse] = React.useState<ResponseState | null>(null)
  const [copied, setCopied] = React.useState(false)
  const [history, setHistory] = React.useState<RequestHistoryItem[]>([])

  const effectiveProjectId =
    selectedProjectId && projects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : projects[0]?.id ?? ""

  React.useEffect(() => {
    if (!effectiveProjectId) return
    let cancelled = false

    async function loadProjectDatabase() {
      setDbLoading(true)
      try {
        const [dbRes, simRes] = await Promise.all([
          fetch(`/api/projects/${effectiveProjectId}/database`, {
            cache: "no-store",
          }),
          fetch(`/api/projects/${effectiveProjectId}/simulation`, {
            cache: "no-store",
          }),
        ])
        if (cancelled) return
        if (dbRes.ok) {
          const payload = (await dbRes.json()) as {
            data: GeneratedDatabaseSummary
          }
          setDatabase(payload.data)
          const firstEntity = payload.data.tables[0]?.entityName ?? ""
          setSelectedEntityName(firstEntity)
          setCustomUrlOverride(null)
          setResponse(null)
          setHistory(loadHistoryFromStorage(effectiveProjectId))
        } else {
          setDatabase(null)
        }
        if (simRes.ok) {
          const simPayload = (await simRes.json()) as {
            data: SimulationConfigInput
          }
          setSimConfig(simPayload.data)
        } else {
          setSimConfig(null)
        }
      } catch {
        if (!cancelled) {
          setDatabase(null)
          setSimConfig(null)
        }
      } finally {
        if (!cancelled) setDbLoading(false)
      }
    }

    void loadProjectDatabase()
    return () => {
      cancelled = true
    }
  }, [effectiveProjectId])

  const activeTable = React.useMemo(() => {
    if (!database?.tables.length) return null
    return (
      database.tables.find((t) => t.entityName === selectedEntityName) ??
      database.tables[0] ??
      null
    )
  }, [database, selectedEntityName])

  const supportsBody =
    method === "POST" || method === "PUT" || method === "PATCH"

  const generatedUrl = React.useMemo(() => {
    if (!effectiveProjectId || !activeTable) return ""
    const base = `/api/mock/${effectiveProjectId}/${activeTable.entityName}`
    if (endpointMode === "single") {
      const idSegment = recordId.trim() || ":recordId"
      return `${base}/${encodeURIComponent(idSegment)}`
    }

    if (method === "GET") {
      const params = new URLSearchParams()
      if (limit.trim() && limit.trim() !== "20") params.set("limit", limit.trim())
      if (offset.trim() && offset.trim() !== "0") params.set("offset", offset.trim())
      if (sortBy.trim()) {
        params.set("sortBy", sortBy.trim())
        params.set("sortOrder", sortOrder)
      }
      for (const f of filters) {
        if (f.column.trim() && f.value.trim()) {
          params.set(f.column.trim(), f.value.trim())
        }
      }
      const qs = params.toString()
      return qs ? `${base}?${qs}` : base
    }

    return base
  }, [
    effectiveProjectId,
    activeTable,
    endpointMode,
    recordId,
    method,
    limit,
    offset,
    sortBy,
    sortOrder,
    filters,
  ])

  const effectiveUrl = customUrlOverride ?? generatedUrl

  const handleMethodChange = (nextMethod: HttpMethod) => {
    setMethod(nextMethod)
    setCustomUrlOverride(null)
    setBodyError(null)
    if (nextMethod === "PUT" || nextMethod === "PATCH" || nextMethod === "DELETE") {
      setEndpointMode("single")
    } else if (nextMethod === "POST") {
      setEndpointMode("collection")
    }
    if (
      (nextMethod === "POST" || nextMethod === "PUT" || nextMethod === "PATCH") &&
      !requestBody.trim() &&
      activeTable
    ) {
      setRequestBody(buildSampleRequestBody(activeTable.structureJson.columns))
    }
  }

  const handleEndpointModeChange = (mode: "collection" | "single") => {
    setEndpointMode(mode)
    setCustomUrlOverride(null)
    if (mode === "single" && method === "POST") {
      setMethod("GET")
    } else if (
      mode === "collection" &&
      (method === "PUT" || method === "PATCH" || method === "DELETE")
    ) {
      setMethod("GET")
    }
  }

  const saveHistoryItem = (item: RequestHistoryItem) => {
    setHistory((prev) => {
      const next = [item, ...prev].slice(0, MAX_HISTORY_ITEMS)
      try {
        window.localStorage.setItem(
          getHistoryStorageKey(item.projectId),
          JSON.stringify(next)
        )
      } catch {
        // Ignore storage quota errors
      }
      return next
    })
  }

  const executeRequest = async (opts?: {
    methodOverride?: HttpMethod
    urlOverride?: string
    headersOverride?: HeaderEntry[]
    bodyOverride?: string
  }) => {
    if (isSending) return

    const reqMethod = opts?.methodOverride ?? method
    const reqUrl = (opts?.urlOverride ?? effectiveUrl).trim()
    const reqHeaders = opts?.headersOverride ?? headers
    const reqBody = opts?.bodyOverride ?? requestBody
    const needsBody =
      reqMethod === "POST" || reqMethod === "PUT" || reqMethod === "PATCH"

    if (!reqUrl || reqUrl.includes(":recordId")) {
      setUrlError("Provide a valid record ID or endpoint URL before sending.")
      toast({
        title: "Invalid endpoint URL",
        description: "Replace :recordId with an actual record ID.",
        variant: "error",
      })
      return
    }

    if (needsBody && reqBody.trim().length > 0) {
      try {
        JSON.parse(reqBody)
      } catch {
        setBodyError("Request body must be valid JSON.")
        toast({
          title: "Invalid JSON body",
          description: "Fix JSON syntax errors before sending.",
          variant: "error",
        })
        return
      }
    }

    setUrlError(null)
    setBodyError(null)
    setIsSending(true)

    const headerMap: Record<string, string> = {}
    for (const h of reqHeaders) {
      if (h.key.trim()) {
        headerMap[h.key.trim()] = h.value
      }
    }

    const startedAt = performance.now()

    try {
      const res = await fetch(reqUrl, {
        method: reqMethod,
        headers: headerMap,
        ...(needsBody && reqBody.trim() ? { body: reqBody } : {}),
      })

      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
      const respHeaders: Array<{ key: string; value: string }> = []
      res.headers.forEach((value, key) => {
        respHeaders.push({ key, value })
      })

      const rawText = await res.text()
      let formattedBody = rawText
      if (rawText.trim()) {
        try {
          formattedBody = JSON.stringify(JSON.parse(rawText), null, 2)
        } catch {
          // Keep non-JSON text as-is
        }
      }

      setResponse({
        statusCode: res.status,
        statusText: res.statusText || (res.ok ? "OK" : "Error"),
        ok: res.ok,
        responseTimeMs: elapsedMs,
        body: formattedBody,
        headers: respHeaders,
        simulated: res.headers.get("x-devshelf-simulated") === "true",
        simulationType: res.headers.get("x-devshelf-simulation-type"),
        simulatedLatencyMs: res.headers.get("x-devshelf-latency-ms"),
        rateLimitRemaining: res.headers.get("x-ratelimit-remaining"),
        rateLimitLimit: res.headers.get("x-ratelimit-limit"),
        retryAfter: res.headers.get("retry-after"),
      })

      if (effectiveProjectId) {
        saveHistoryItem({
          id: `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          projectId: effectiveProjectId,
          entityName: activeTable?.entityName ?? "custom",
          method: reqMethod,
          url: reqUrl,
          statusCode: res.status,
          ok: res.ok,
          responseTimeMs: elapsedMs,
          timestamp: new Date().toISOString(),
          headers: sanitizeHeadersForHistory(reqHeaders),
          body: needsBody ? reqBody : "",
        })
      }

      toast({
        title: `${reqMethod} ${res.status}`,
        description: `Completed in ${elapsedMs} ms.`,
        variant: res.ok ? "success" : "error",
      })
    } catch (err) {
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
      const msg =
        err instanceof Error ? err.message : "Network request failed."
      setResponse({
        statusCode: 0,
        statusText: "Network Error",
        ok: false,
        responseTimeMs: elapsedMs,
        body: "",
        headers: [],
        simulated: false,
        simulationType: null,
        simulatedLatencyMs: null,
        rateLimitRemaining: null,
        rateLimitLimit: null,
        retryAfter: null,
        networkError: msg,
      })
      toast({
        title: "Network failure",
        description: msg,
        variant: "error",
      })
    } finally {
      setIsSending(false)
    }
  }

  const handleClear = () => {
    setRecordId("")
    setCustomUrlOverride(null)
    setRequestBody("")
    setFilters([])
    setSortBy("")
    setLimit("20")
    setOffset("0")
    setBodyError(null)
    setUrlError(null)
    setResponse(null)
  }

  const handleRerunHistory = (item: RequestHistoryItem) => {
    const restoredHeaders: HeaderEntry[] =
      item.headers.length > 0
        ? item.headers.map((h, i) => ({
            id: `h-restored-${i}`,
            key: h.key,
            value: h.value,
          }))
        : [{ id: "h-1", key: "Content-Type", value: "application/json" }]

    setMethod(item.method)
    setCustomUrlOverride(item.url)
    setHeaders(restoredHeaders)
    setRequestBody(item.body)
    void executeRequest({
      methodOverride: item.method,
      urlOverride: item.url,
      headersOverride: restoredHeaders,
      bodyOverride: item.body,
    })
  }

  const handleClearHistory = () => {
    if (!effectiveProjectId) return
    setHistory([])
    try {
      window.localStorage.removeItem(getHistoryStorageKey(effectiveProjectId))
    } catch {
      // Ignore
    }
    toast({ title: "Request history cleared", variant: "info" })
  }

  const handleCopyResponse = async () => {
    if (!response?.body) return
    try {
      await navigator.clipboard.writeText(response.body)
      setCopied(true)
      toast({ title: "Response copied to clipboard", variant: "success" })
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      toast({ title: "Could not copy response", variant: "error" })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="API Playground"
        description="Test your generated PostgreSQL REST endpoints with real HTTP requests, headers, query params, and request history."
        actions={<Badge variant="success">Live Phase 5 Engine</Badge>}
      />

      {projectsLoading ? (
        <Card>
          <CardContent className="flex h-48 items-center justify-center">
            <Spinner size="lg" label="Loading projects..." />
          </CardContent>
        </Card>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={Database}
          title="No projects available"
          description="Create a project, generate a schema, and materialize PostgreSQL tables before testing endpoints."
          action={
            <Button type="button" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="size-4" />
              Create Project
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Project & Entity Selectors */}
          <Card>
            <CardContent className="grid gap-4 p-5 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Project</Label>
                <Select
                  value={effectiveProjectId}
                  onValueChange={(value) => {
                    if (value) setSelectedProjectId(value)
                  }}
                >
                  <SelectTrigger aria-label="Select project">
                    <SelectValue>
                      {(value: string | null) =>
                        projects.find((p) => p.id === value)?.name ??
                        "Select project"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Entity</Label>
                <Select
                  value={activeTable?.entityName ?? ""}
                  disabled={dbLoading || !database?.tables.length}
                  onValueChange={(value) => {
                    if (value) {
                      setSelectedEntityName(value)
                      setCustomUrlOverride(null)
                      setSortBy("")
                      setFilters([])
                    }
                  }}
                >
                  <SelectTrigger aria-label="Select entity">
                    <SelectValue>
                      {(value: string | null) =>
                        value || (dbLoading ? "Loading..." : "No entities")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(database?.tables ?? []).map((t) => (
                      <SelectItem key={t.id} value={t.entityName}>
                        {t.entityName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Endpoint Type</Label>
                <Select
                  value={endpointMode}
                  disabled={!activeTable}
                  onValueChange={(value) => {
                    if (value === "collection" || value === "single") {
                      handleEndpointModeChange(value)
                    }
                  }}
                >
                  <SelectTrigger aria-label="Select endpoint type">
                    <SelectValue>
                      {(value: string | null) =>
                        value === "single"
                          ? "Single Record (/:recordId)"
                          : "Collection (/:entity)"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="collection">
                      Collection (/:entity)
                    </SelectItem>
                    <SelectItem value="single">
                      Single Record (/:recordId)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Simulation Status Banner */}
          {simConfig ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    simConfig.latencyEnabled ||
                    simConfig.randomErrorEnabled ||
                    simConfig.customErrorEnabled ||
                    simConfig.rateLimitEnabled
                      ? "warning"
                      : "secondary"
                  }
                >
                  {simConfig.latencyEnabled ||
                  simConfig.randomErrorEnabled ||
                  simConfig.customErrorEnabled ||
                  simConfig.rateLimitEnabled
                    ? "Simulation Enabled"
                    : "Simulation Disabled"}
                </Badge>
                {simConfig.latencyEnabled ? (
                  <Badge variant="outline">
                    Latency: {simConfig.latencyMinMs}–{simConfig.latencyMaxMs} ms
                  </Badge>
                ) : null}
                {simConfig.randomErrorEnabled ? (
                  <Badge variant="outline">
                    Random Error: {simConfig.randomErrorProbability}% (
                    {simConfig.randomErrorStatus})
                  </Badge>
                ) : null}
                {simConfig.customErrorEnabled ? (
                  <Badge variant="outline">
                    Custom Error: {simConfig.customErrorStatus}
                  </Badge>
                ) : null}
                {simConfig.rateLimitEnabled ? (
                  <Badge variant="outline">
                    Rate Limit: {simConfig.rateLimitMaxRequests} /{" "}
                    {simConfig.rateLimitWindowSeconds}s
                  </Badge>
                ) : null}
              </div>
              <Link
                href={`/projects/${effectiveProjectId}`}
                className="font-medium text-foreground underline underline-offset-2"
              >
                Configure Simulation →
              </Link>
            </div>
          ) : null}

          {!dbLoading && (!database?.generated || !activeTable) ? (
            <EmptyState
              icon={Sparkles}
              title="No generated database tables for this project"
              description="Generate a schema and click Generate Database on the Schema Generator page to expose live REST endpoints."
              action={
                <Link href="/generator">
                  <Button type="button">
                    <Sparkles className="size-4" />
                    Go to Schema Generator
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left / Top: Request Builder */}
              <div className="min-w-0 space-y-6 lg:col-span-7">
                <Card>
                  <CardHeader className="pb-4">
                    <CardTitle>Request Builder</CardTitle>
                    <CardDescription>
                      Configure method, URL, headers, query parameters, and JSON
                      body.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="w-full sm:w-32">
                        <Select
                          value={method}
                          onValueChange={(value) => {
                            if (value && METHODS.includes(value as HttpMethod)) {
                              handleMethodChange(value as HttpMethod)
                            }
                          }}
                        >
                          <SelectTrigger aria-label="HTTP method">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {METHODS.map((m) => (
                              <SelectItem key={m} value={m}>
                                {m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="min-w-0 flex-1">
                        <Input
                          aria-label="Request URL"
                          value={effectiveUrl}
                          onChange={(e) => {
                            setCustomUrlOverride(e.target.value)
                            if (urlError) setUrlError(null)
                          }}
                          aria-invalid={Boolean(urlError)}
                          className="font-mono text-xs"
                        />
                      </div>
                    </div>

                    {endpointMode === "single" ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="record-id-input">Record ID</Label>
                        <Input
                          id="record-id-input"
                          placeholder="Paste record UUID / ID..."
                          value={recordId}
                          onChange={(e) => {
                            setRecordId(e.target.value)
                            setCustomUrlOverride(null)
                            if (urlError) setUrlError(null)
                          }}
                          className="font-mono text-xs"
                        />
                      </div>
                    ) : null}

                    {urlError ? (
                      <p className="text-xs text-destructive">{urlError}</p>
                    ) : null}

                    <Tabs defaultValue="body">
                      <TabsList className="max-w-full flex-wrap">
                        <TabsTrigger value="body">Body</TabsTrigger>
                        <TabsTrigger value="params">Query Params</TabsTrigger>
                        <TabsTrigger value="headers">
                          Headers ({headers.length})
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="body" className="space-y-2 pt-2">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="pg-request-body">
                            JSON Request Body
                          </Label>
                          {supportsBody && activeTable ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setRequestBody(
                                  buildSampleRequestBody(
                                    activeTable.structureJson.columns
                                  )
                                )
                                setBodyError(null)
                              }}
                            >
                              Insert Sample Body
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Body not sent for {method} requests
                            </span>
                          )}
                        </div>
                        <Textarea
                          id="pg-request-body"
                          rows={8}
                          disabled={!supportsBody}
                          value={requestBody}
                          onChange={(e) => {
                            setRequestBody(e.target.value)
                            if (bodyError) setBodyError(null)
                          }}
                          aria-invalid={Boolean(bodyError)}
                          placeholder={
                            supportsBody
                              ? '{\n  "field": "value"\n}'
                              : "Switch to POST, PUT, or PATCH to send a JSON body"
                          }
                          className="min-h-40 font-mono text-xs"
                        />
                        {bodyError ? (
                          <p className="text-xs text-destructive">{bodyError}</p>
                        ) : null}
                      </TabsContent>

                      <TabsContent value="params" className="space-y-4 pt-2">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label htmlFor="qp-limit">limit</Label>
                            <Input
                              id="qp-limit"
                              type="number"
                              min={1}
                              max={100}
                              value={limit}
                              onChange={(e) => {
                                setLimit(e.target.value)
                                setCustomUrlOverride(null)
                              }}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="qp-offset">offset</Label>
                            <Input
                              id="qp-offset"
                              type="number"
                              min={0}
                              value={offset}
                              onChange={(e) => {
                                setOffset(e.target.value)
                                setCustomUrlOverride(null)
                              }}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>sortBy</Label>
                            <Select
                              value={sortBy || "__default__"}
                              onValueChange={(value) => {
                                setSortBy(
                                  value && value !== "__default__" ? value : ""
                                )
                                setCustomUrlOverride(null)
                              }}
                            >
                              <SelectTrigger aria-label="Sort by column">
                                <SelectValue>
                                  {(value: string | null) =>
                                    value && value !== "__default__"
                                      ? value
                                      : "Default (PK)"
                                  }
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__default__">
                                  Default (PK)
                                </SelectItem>
                                {(activeTable?.structureJson.columns ?? []).map(
                                  (col) => (
                                    <SelectItem key={col.name} value={col.name}>
                                      {col.name}
                                    </SelectItem>
                                  )
                                )}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label>sortOrder</Label>
                            <Select
                              value={sortOrder}
                              onValueChange={(value) => {
                                if (value === "asc" || value === "desc") {
                                  setSortOrder(value)
                                  setCustomUrlOverride(null)
                                }
                              }}
                            >
                              <SelectTrigger aria-label="Sort order">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="asc">asc</SelectItem>
                                <SelectItem value="desc">desc</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label>Exact-Match Filters</Label>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                const firstCol =
                                  activeTable?.structureJson.columns[0]?.name ?? ""
                                setFilters((prev) => [
                                  ...prev,
                                  {
                                    id: `f-${Date.now()}`,
                                    column: firstCol,
                                    value: "",
                                  },
                                ])
                                setCustomUrlOverride(null)
                              }}
                            >
                              <Plus className="size-3.5" />
                              Add Filter
                            </Button>
                          </div>
                          {filters.map((f) => (
                            <div
                              key={f.id}
                              className="flex items-center gap-2"
                            >
                              <Input
                                aria-label="Filter column"
                                placeholder="column"
                                value={f.column}
                                onChange={(e) => {
                                  setFilters((prev) =>
                                    prev.map((item) =>
                                      item.id === f.id
                                        ? { ...item, column: e.target.value }
                                        : item
                                    )
                                  )
                                  setCustomUrlOverride(null)
                                }}
                                className="font-mono text-xs"
                              />
                              <Input
                                aria-label="Filter value"
                                placeholder="value"
                                value={f.value}
                                onChange={(e) => {
                                  setFilters((prev) =>
                                    prev.map((item) =>
                                      item.id === f.id
                                        ? { ...item, value: e.target.value }
                                        : item
                                    )
                                  )
                                  setCustomUrlOverride(null)
                                }}
                                className="font-mono text-xs"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Remove filter"
                                onClick={() => {
                                  setFilters((prev) =>
                                    prev.filter((item) => item.id !== f.id)
                                  )
                                  setCustomUrlOverride(null)
                                }}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </TabsContent>

                      <TabsContent value="headers" className="space-y-2 pt-2">
                        <div className="flex items-center justify-between">
                          <Label>HTTP Headers</Label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setHeaders((prev) => [
                                ...prev,
                                { id: `h-${Date.now()}`, key: "", value: "" },
                              ])
                            }
                          >
                            <Plus className="size-3.5" />
                            Add Header
                          </Button>
                        </div>
                        {headers.map((h) => (
                          <div key={h.id} className="flex items-center gap-2">
                            <Input
                              aria-label="Header name"
                              placeholder="Header-Name"
                              value={h.key}
                              onChange={(e) =>
                                setHeaders((prev) =>
                                  prev.map((item) =>
                                    item.id === h.id
                                      ? { ...item, key: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="font-mono text-xs"
                            />
                            <Input
                              aria-label="Header value"
                              placeholder="value"
                              value={h.value}
                              onChange={(e) =>
                                setHeaders((prev) =>
                                  prev.map((item) =>
                                    item.id === h.id
                                      ? { ...item, value: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="font-mono text-xs"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Remove header"
                              onClick={() =>
                                setHeaders((prev) =>
                                  prev.filter((item) => item.id !== h.id)
                                )
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        ))}
                      </TabsContent>
                    </Tabs>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <Button
                        type="button"
                        disabled={isSending}
                        onClick={() => void executeRequest()}
                      >
                        {isSending ? (
                          <Spinner
                            size="sm"
                            className="text-primary-foreground"
                          />
                        ) : (
                          <Send className="size-3.5" />
                        )}
                        {isSending ? "Sending..." : "Send Request"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSending}
                        onClick={handleClear}
                      >
                        <Eraser className="size-3.5" />
                        Clear
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <RequestHistoryPanel
                  history={history}
                  isSending={isSending}
                  onRerun={handleRerunHistory}
                  onClear={handleClearHistory}
                />
              </div>

              {/* Right Column: Response Viewer */}
              <Card className="flex min-w-0 flex-col lg:col-span-5">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-4">
                  <div>
                    <CardTitle>Response</CardTitle>
                    <CardDescription>
                      Live output from the Phase 5 REST engine.
                    </CardDescription>
                  </div>
                  {response ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={response.ok ? "success" : "destructive"}
                      >
                        {response.statusCode || "ERR"} {response.statusText}
                      </Badge>
                      {response.simulated ? (
                        <Badge variant="warning">
                          Simulated
                          {response.simulationType
                            ? ` (${response.simulationType})`
                            : ""}
                          {response.simulatedLatencyMs
                            ? ` +${response.simulatedLatencyMs}ms`
                            : ""}
                        </Badge>
                      ) : (
                        <Badge variant="outline">Real Response</Badge>
                      )}
                      {response.rateLimitLimit ? (
                        <Badge variant="outline">
                          Quota: {response.rateLimitRemaining ?? "0"}/
                          {response.rateLimitLimit}
                          {response.retryAfter
                            ? ` (Retry-After: ${response.retryAfter}s)`
                            : ""}
                        </Badge>
                      ) : null}
                      <Badge variant="outline">
                        <Clock className="size-3" />
                        {response.responseTimeMs} ms
                      </Badge>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!response.body}
                        onClick={() => void handleCopyResponse()}
                      >
                        {copied ? (
                          <Check className="size-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        {copied ? "Copied" : "Copy"}
                      </Button>
                    </div>
                  ) : null}
                </CardHeader>

                <CardContent className="flex-1 pt-4">
                  {isSending ? (
                    <div className="flex h-64 items-center justify-center">
                      <Spinner size="lg" label="Executing request..." />
                    </div>
                  ) : !response ? (
                    <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-6 text-center text-xs text-muted-foreground">
                      Configure a request and click{" "}
                      <span className="mx-1 font-medium text-foreground">
                        Send Request
                      </span>{" "}
                      to inspect the live response.
                    </div>
                  ) : response.networkError ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                        <div>
                          <p className="font-medium">Network failure</p>
                          <p className="mt-1">{response.networkError}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <Tabs defaultValue="body">
                      <TabsList className="max-w-full flex-wrap">
                        <TabsTrigger value="body">Response Body</TabsTrigger>
                        <TabsTrigger value="headers">
                          Headers ({response.headers.length})
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="body" className="pt-2">
                        {response.body ? (
                          <pre className="max-h-[540px] overflow-auto rounded-lg border border-border bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100">
                            {response.body}
                          </pre>
                        ) : (
                          <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 text-xs text-muted-foreground">
                            Empty response body (HTTP {response.statusCode})
                          </div>
                        )}
                      </TabsContent>

                      <TabsContent value="headers" className="pt-2">
                        <div className="max-h-[540px] divide-y divide-border overflow-auto rounded-lg border border-border bg-muted/20 text-xs">
                          {response.headers.map((h) => (
                            <div
                              key={h.key}
                              className="flex flex-wrap justify-between gap-2 px-3 py-2 font-mono"
                            >
                              <span className="font-medium text-foreground">
                                {h.key}
                              </span>
                              <span className="text-muted-foreground">
                                {h.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      </TabsContent>
                    </Tabs>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
