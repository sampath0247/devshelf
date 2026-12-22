"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Database,
  GitFork,
  KeyRound,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TableProperties,
  Trash2,
} from "lucide-react"
import { DynamicRecordFormDialog } from "@/components/data-explorer/dynamic-record-form"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatCellValue } from "@/lib/mock-api/client-helpers"
import type { GeneratedDatabaseSummary } from "@/types/devshelf"

export default function DataExplorerPage() {
  const { projects, isLoading: projectsLoading, setCreateDialogOpen } =
    useProjects()
  const { toast } = useToast()

  const [selectedProjectId, setSelectedProjectId] = React.useState("")
  const [dbSummary, setDbSummary] =
    React.useState<GeneratedDatabaseSummary | null>(null)
  const [dbLoading, setDbLoading] = React.useState(false)
  const [dbError, setDbError] = React.useState<string | null>(null)

  const [selectedEntityName, setSelectedEntityName] = React.useState("")
  const [explorerTab, setExplorerTab] = React.useState<"records" | "structure">(
    "records"
  )

  // Server-side pagination, sorting, and exact-match filtering
  const [limit, setLimit] = React.useState(10)
  const [offset, setOffset] = React.useState(0)
  const [sortBy, setSortBy] = React.useState("")
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("asc")
  const [filterColumn, setFilterColumn] = React.useState("")
  const [filterInput, setFilterInput] = React.useState("")
  const [appliedFilter, setAppliedFilter] = React.useState<{
    column: string
    value: string
  } | null>(null)

  const [records, setRecords] = React.useState<Record<string, unknown>[]>([])
  const [totalRecords, setTotalRecords] = React.useState(0)
  const [recordsLoading, setRecordsLoading] = React.useState(false)
  const [recordsError, setRecordsError] = React.useState<string | null>(null)
  const [reloadTick, setReloadTick] = React.useState(0)

  // Dynamic Create / Edit / Delete modals
  const [formOpen, setFormOpen] = React.useState(false)
  const [formMode, setFormMode] = React.useState<"create" | "edit">("create")
  const [editingRecord, setEditingRecord] = React.useState<Record<
    string,
    unknown
  > | null>(null)
  const [deletingRecord, setDeletingRecord] = React.useState<Record<
    string,
    unknown
  > | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const effectiveProjectId =
    selectedProjectId && projects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : projects[0]?.id ?? ""

  React.useEffect(() => {
    if (!effectiveProjectId) return
    let cancelled = false

    async function loadGeneratedDb() {
      setDbLoading(true)
      setDbError(null)
      try {
        const res = await fetch(
          `/api/projects/${effectiveProjectId}/database`,
          { cache: "no-store" }
        )
        if (cancelled) return
        if (!res.ok) {
          const errBody = (await res.json()) as { error?: string }
          setDbError(errBody.error ?? "Failed to load database metadata.")
          setDbSummary(null)
          return
        }
        const payload = (await res.json()) as {
          data: GeneratedDatabaseSummary
        }
        setDbSummary(payload.data)
        const firstTable = payload.data.tables[0]
        setSelectedEntityName(firstTable?.entityName ?? "")
        setOffset(0)
        setSortBy("")
        setAppliedFilter(null)
        setFilterInput("")
        setFilterColumn(firstTable?.structureJson.columns[0]?.name ?? "")
      } catch {
        if (!cancelled) {
          setDbError("Unable to reach the database metadata API.")
          setDbSummary(null)
        }
      } finally {
        if (!cancelled) {
          setDbLoading(false)
        }
      }
    }

    void loadGeneratedDb()
    return () => {
      cancelled = true
    }
  }, [effectiveProjectId])

  const activeTable = React.useMemo(() => {
    if (!dbSummary?.tables.length) return null
    return (
      dbSummary.tables.find((t) => t.entityName === selectedEntityName) ??
      dbSummary.tables[0] ??
      null
    )
  }, [dbSummary, selectedEntityName])

  const columns = activeTable?.structureJson.columns ?? []
  const pkColumnName = columns.find((c) => c.primaryKey)?.name ?? "id"

  React.useEffect(() => {
    if (!effectiveProjectId || !activeTable) return
    let cancelled = false

    async function loadRecords() {
      setRecordsLoading(true)
      setRecordsError(null)
      try {
        const params = new URLSearchParams()
        params.set("limit", String(limit))
        params.set("offset", String(offset))
        if (sortBy) {
          params.set("sortBy", sortBy)
          params.set("sortOrder", sortOrder)
        }
        if (appliedFilter && appliedFilter.column && appliedFilter.value) {
          params.set(appliedFilter.column, appliedFilter.value)
        }

        const res = await fetch(
          `/api/mock/${effectiveProjectId}/${activeTable!.entityName}?${params.toString()}`,
          { cache: "no-store" }
        )
        if (cancelled) return

        const payload = (await res.json()) as {
          success?: boolean
          data?: Record<string, unknown>[]
          pagination?: { total: number }
          message?: string
          error?: string
        }

        if (!res.ok || !payload.success) {
          setRecordsError(
            payload.message ?? payload.error ?? "Failed to load records."
          )
          setRecords([])
          setTotalRecords(0)
          return
        }

        setRecords(Array.isArray(payload.data) ? payload.data : [])
        setTotalRecords(payload.pagination?.total ?? 0)
      } catch {
        if (!cancelled) {
          setRecordsError("Unable to reach the records API.")
          setRecords([])
          setTotalRecords(0)
        }
      } finally {
        if (!cancelled) {
          setRecordsLoading(false)
        }
      }
    }

    void loadRecords()
    return () => {
      cancelled = true
    }
  }, [
    effectiveProjectId,
    activeTable,
    limit,
    offset,
    sortBy,
    sortOrder,
    appliedFilter,
    reloadTick,
  ])

  const handleSelectEntity = (entityName: string) => {
    setSelectedEntityName(entityName)
    setOffset(0)
    setSortBy("")
    setSortOrder("asc")
    setAppliedFilter(null)
    setFilterInput("")
    const nextTable = dbSummary?.tables.find((t) => t.entityName === entityName)
    setFilterColumn(nextTable?.structureJson.columns[0]?.name ?? "")
  }

  const handleToggleSort = (colName: string) => {
    if (sortBy === colName) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
    } else {
      setSortBy(colName)
      setSortOrder("asc")
    }
    setOffset(0)
  }

  const handleApplyFilter = (event: React.FormEvent) => {
    event.preventDefault()
    if (!filterColumn || !filterInput.trim()) {
      setAppliedFilter(null)
      setOffset(0)
      return
    }
    setAppliedFilter({ column: filterColumn, value: filterInput.trim() })
    setOffset(0)
  }

  const handleConfirmDelete = async () => {
    if (!deletingRecord || !effectiveProjectId || !activeTable) return
    const pkValue = deletingRecord[pkColumnName]
    setIsDeleting(true)
    try {
      const res = await fetch(
        `/api/mock/${effectiveProjectId}/${activeTable.entityName}/${encodeURIComponent(String(pkValue))}`,
        { method: "DELETE" }
      )
      const body = (await res.json()) as {
        success?: boolean
        message?: string
        error?: string
      }

      if (!res.ok) {
        toast({
          title: "Delete blocked",
          description: body.message ?? body.error ?? "Could not delete record.",
          variant: "error",
        })
        return
      }

      toast({
        title: "Record deleted",
        description: `Deleted record ${String(pkValue)} from PostgreSQL.`,
        variant: "info",
      })
      setDeletingRecord(null)
      setReloadTick((t) => t + 1)
    } catch {
      toast({
        title: "Network failure",
        description: "Unable to delete record.",
        variant: "error",
      })
    } finally {
      setIsDeleting(false)
    }
  }

  const showingFrom = totalRecords === 0 ? 0 : offset + 1
  const showingTo = Math.min(offset + records.length, totalRecords)

  return (
    <div className="space-y-6">
      <PageHeading
        title="Data Explorer"
        description="Browse, create, edit, and delete real PostgreSQL records across your generated project tables."
        actions={
          activeTable ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={recordsLoading}
                onClick={() => setReloadTick((t) => t + 1)}
              >
                <RefreshCw className="size-3.5" />
                Refresh
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setFormMode("create")
                  setEditingRecord(null)
                  setFormOpen(true)
                }}
              >
                <Plus className="size-3.5" />
                Create Record
              </Button>
            </div>
          ) : null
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
          icon={Database}
          title="No projects available"
          description="Create a project, generate a schema, and materialize PostgreSQL tables first."
          action={
            <Button type="button" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="size-4" />
              Create Project
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Project & Entity Selector Bar */}
          <Card>
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full space-y-1.5 sm:max-w-xs">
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

              {dbSummary?.generated && dbSummary.tables.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {dbSummary.tables.map((t) => {
                    const isSelected = t.entityName === activeTable?.entityName
                    return (
                      <Button
                        key={t.id}
                        type="button"
                        variant={isSelected ? "default" : "outline"}
                        size="sm"
                        onClick={() => handleSelectEntity(t.entityName)}
                        className="font-mono"
                      >
                        {t.entityName}
                      </Button>
                    )
                  })}
                </div>
              ) : null}
            </CardContent>
          </Card>

          {dbLoading ? (
            <Card>
              <CardContent className="flex h-52 items-center justify-center">
                <Spinner
                  size="lg"
                  label="Loading generated database structure..."
                />
              </CardContent>
            </Card>
          ) : dbError ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 px-6 py-10 text-center">
              <AlertCircle className="size-7 text-red-600" />
              <h3 className="mt-3 text-sm font-semibold text-red-900">
                Could not load database metadata
              </h3>
              <p className="mt-1 text-xs text-red-700">{dbError}</p>
            </div>
          ) : !dbSummary?.generated || !activeTable ? (
            <EmptyState
              icon={TableProperties}
              title="No PostgreSQL tables generated yet"
              description="Generate a schema and click Generate Database on the Schema Generator page to browse and manage records."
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
            <Tabs
              value={explorerTab}
              onValueChange={(v) => {
                if (v === "records" || v === "structure") setExplorerTab(v)
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <TabsList>
                  <TabsTrigger value="records">
                    <Database className="size-3.5" />
                    Records ({totalRecords})
                  </TabsTrigger>
                  <TabsTrigger value="structure">
                    <TableProperties className="size-3.5" />
                    Structure &amp; Schema
                  </TabsTrigger>
                </TabsList>

                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline" className="font-mono">
                    {activeTable.tableName}
                  </Badge>
                  <Badge variant="success">
                    v{dbSummary.schemaVersion}
                  </Badge>
                </div>
              </div>

              {/* Records View */}
              <TabsContent value="records" className="space-y-4">
                {/* Exact-match Filter Bar */}
                <form
                  onSubmit={handleApplyFilter}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <div className="w-full sm:w-48">
                    <Select
                      value={filterColumn}
                      onValueChange={(v) => {
                        if (v) setFilterColumn(v)
                      }}
                    >
                      <SelectTrigger aria-label="Filter column">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {columns.map((c) => (
                          <SelectItem key={c.name} value={c.name}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="relative flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      aria-label="Filter value"
                      placeholder="Exact match value..."
                      value={filterInput}
                      onChange={(e) => setFilterInput(e.target.value)}
                      className="pl-9 font-mono text-xs"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Button type="submit" variant="outline" size="sm">
                      Filter
                    </Button>
                    {appliedFilter ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setFilterInput("")
                          setAppliedFilter(null)
                          setOffset(0)
                        }}
                      >
                        Clear
                      </Button>
                    ) : null}
                  </div>
                </form>

                {recordsLoading ? (
                  <Card>
                    <CardContent className="flex h-52 items-center justify-center">
                      <Spinner size="lg" label="Loading PostgreSQL records..." />
                    </CardContent>
                  </Card>
                ) : recordsError ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 px-6 py-10 text-center">
                    <AlertCircle className="size-7 text-red-600" />
                    <h3 className="mt-3 text-sm font-semibold text-red-900">
                      Error loading records
                    </h3>
                    <p className="mt-1 text-xs text-red-700">{recordsError}</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-4"
                      onClick={() => setReloadTick((t) => t + 1)}
                    >
                      Retry
                    </Button>
                  </div>
                ) : records.length === 0 ? (
                  <EmptyState
                    icon={Database}
                    title={
                      appliedFilter
                        ? "No matching records"
                        : `No records in ${activeTable.entityName}`
                    }
                    description={
                      appliedFilter
                        ? "No rows matched your exact-match filter."
                        : "Create your first record to insert a row into PostgreSQL."
                    }
                    action={
                      appliedFilter ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setFilterInput("")
                            setAppliedFilter(null)
                            setOffset(0)
                          }}
                        >
                          Clear Filter
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          onClick={() => {
                            setFormMode("create")
                            setEditingRecord(null)
                            setFormOpen(true)
                          }}
                        >
                          <Plus className="size-4" />
                          Create Record
                        </Button>
                      )
                    }
                  />
                ) : (
                  <Card>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {columns.map((col) => {
                            const isSorted = sortBy === col.name
                            return (
                              <TableHead key={col.name}>
                                <button
                                  type="button"
                                  onClick={() => handleToggleSort(col.name)}
                                  className="inline-flex items-center gap-1 hover:text-foreground"
                                >
                                  <span>{col.name}</span>
                                  {isSorted ? (
                                    sortOrder === "asc" ? (
                                      <ArrowUp className="size-3" />
                                    ) : (
                                      <ArrowDown className="size-3" />
                                    )
                                  ) : null}
                                </button>
                              </TableHead>
                            )
                          })}
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {records.map((row) => {
                          const pkVal = String(row[pkColumnName] ?? "")
                          return (
                            <TableRow key={pkVal}>
                              {columns.map((col) => (
                                <TableCell
                                  key={col.name}
                                  className="max-w-xs truncate font-mono text-xs"
                                  title={formatCellValue(row[col.name])}
                                >
                                  {formatCellValue(row[col.name])}
                                </TableCell>
                              ))}
                              <TableCell className="text-right">
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Edit record ${pkVal}`}
                                    onClick={() => {
                                      setFormMode("edit")
                                      setEditingRecord(row)
                                      setFormOpen(true)
                                    }}
                                  >
                                    <Pencil className="size-3.5" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Delete record ${pkVal}`}
                                    onClick={() => setDeletingRecord(row)}
                                    className="text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>

                    {/* Server-Side Pagination Footer */}
                    <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:flex-row">
                      <span>
                        Showing {showingFrom}–{showingTo} of {totalRecords}{" "}
                        records
                      </span>
                      <div className="flex items-center gap-2">
                        <Select
                          value={String(limit)}
                          onValueChange={(v) => {
                            if (v) {
                              setLimit(Number(v))
                              setOffset(0)
                            }
                          }}
                        >
                          <SelectTrigger
                            aria-label="Page size"
                            className="h-7 w-24 text-xs"
                          >
                            <SelectValue>
                              {(v: string | null) => `${v ?? limit} / page`}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="10">10 / page</SelectItem>
                            <SelectItem value="20">20 / page</SelectItem>
                            <SelectItem value="50">50 / page</SelectItem>
                          </SelectContent>
                        </Select>

                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          disabled={offset === 0}
                          aria-label="Previous page"
                          onClick={() =>
                            setOffset((prev) => Math.max(0, prev - limit))
                          }
                        >
                          <ChevronLeft className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          disabled={offset + records.length >= totalRecords}
                          aria-label="Next page"
                          onClick={() => setOffset((prev) => prev + limit)}
                        >
                          <ChevronRight className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}
              </TabsContent>

              {/* Structure & Schema View */}
              <TabsContent value="structure">
                <Card>
                  <CardHeader className="border-b border-border/70 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="font-mono text-base">
                          {activeTable.entityName}
                        </CardTitle>
                        <CardDescription className="mt-1 text-xs">
                          {activeTable.structureJson.description}
                        </CardDescription>
                      </div>
                      <Badge variant="outline" className="font-mono text-xs">
                        {activeTable.tableName}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-4">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Column</TableHead>
                          <TableHead>Logical Type</TableHead>
                          <TableHead>PostgreSQL Type</TableHead>
                          <TableHead>Constraints</TableHead>
                          <TableHead>Foreign Key</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {columns.map((col) => (
                          <TableRow key={col.name}>
                            <TableCell className="font-mono text-xs font-medium">
                              {col.name}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {col.logicalType}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="font-mono">
                                {col.postgresType}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap items-center gap-1">
                                {col.primaryKey ? (
                                  <Badge variant="info">
                                    <KeyRound className="size-3" />
                                    PK
                                  </Badge>
                                ) : null}
                                {!col.nullable ? (
                                  <Badge variant="secondary">NOT NULL</Badge>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    NULL
                                  </span>
                                )}
                                {col.unique && !col.primaryKey ? (
                                  <Badge variant="outline">UNIQUE</Badge>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-sky-700">
                              {col.references ? (
                                <span className="inline-flex items-center gap-1">
                                  <Link2 className="size-3" />
                                  {col.references.tableName}.
                                  {col.references.column}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>

                    {activeTable.structureJson.relationships.length > 0 ? (
                      <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-3">
                        <p className="flex items-center gap-1.5 text-xs font-medium">
                          <GitFork className="size-3.5 text-muted-foreground" />
                          Relationships
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {activeTable.structureJson.relationships.map(
                            (rel, i) => (
                              <div
                                key={`${rel.sourceEntity}-${rel.targetEntity}-${i}`}
                                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 font-mono text-[11px]"
                              >
                                <span>
                                  {rel.sourceEntity}.{rel.sourceColumn}
                                </span>
                                <ArrowRight className="size-3 text-muted-foreground" />
                                <span>
                                  {rel.targetEntity}.{rel.targetColumn}
                                </span>
                                <Badge variant="info">{rel.type}</Badge>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          )}
        </div>
      )}

      {/* Dynamic Create / Edit Record Modal */}
      {activeTable ? (
        <DynamicRecordFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          mode={formMode}
          projectId={effectiveProjectId}
          entityName={activeTable.entityName}
          columns={columns}
          pkColumnName={pkColumnName}
          initialRecord={editingRecord}
          onSaved={() => setReloadTick((t) => t + 1)}
        />
      ) : null}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingRecord)}
        onOpenChange={(open) => {
          if (!isDeleting && !open) setDeletingRecord(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Record</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete record{" "}
              <code className="font-mono text-xs text-foreground">
                {String(deletingRecord?.[pkColumnName] ?? "")}
              </code>{" "}
              from{" "}
              <code className="font-mono text-xs text-foreground">
                {activeTable?.entityName}
              </code>
              ? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeletingRecord(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              {isDeleting ? (
                <Spinner size="sm" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              {isDeleting ? "Deleting..." : "Confirm Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
