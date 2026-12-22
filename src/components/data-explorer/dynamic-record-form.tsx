"use client"

import * as React from "react"
import { KeyRound, Link2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/shared/toast-provider"
import type { GeneratedColumnMetadata } from "@/db/schema/generated-tables"
import { coerceFormValuesToPayload } from "@/lib/mock-api/client-helpers"

interface DynamicRecordFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "create" | "edit"
  projectId: string
  entityName: string
  columns: GeneratedColumnMetadata[]
  pkColumnName: string
  initialRecord?: Record<string, unknown> | null
  onSaved: () => void
}

function buildInitialValues(
  columns: GeneratedColumnMetadata[],
  initialRecord?: Record<string, unknown> | null
): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {}
  for (const col of columns) {
    const existing = initialRecord?.[col.name]
    if (col.logicalType === "boolean") {
      if (typeof existing === "boolean") {
        values[col.name] = existing
      } else if (typeof col.defaultValue === "boolean") {
        values[col.name] = col.defaultValue
      } else {
        values[col.name] = false
      }
    } else if (existing !== undefined && existing !== null) {
      values[col.name] =
        typeof existing === "object"
          ? JSON.stringify(existing, null, 2)
          : String(existing)
    } else {
      values[col.name] = ""
    }
  }
  return values
}

function RecordFormBody({
  mode,
  projectId,
  entityName,
  columns,
  pkColumnName,
  initialRecord,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit"
  projectId: string
  entityName: string
  columns: GeneratedColumnMetadata[]
  pkColumnName: string
  initialRecord?: Record<string, unknown> | null
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const [values, setValues] = React.useState<Record<string, string | boolean>>(
    () => buildInitialValues(columns, initialRecord)
  )
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  )
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    const { payload, errors } = coerceFormValuesToPayload(
      columns,
      values,
      mode
    )
    if (!payload || Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      toast({
        title: "Validation error",
        description: "Please fix the highlighted fields.",
        variant: "error",
      })
      return
    }

    setFieldErrors({})
    setServerError(null)
    setIsSubmitting(true)

    try {
      const recordPk = initialRecord?.[pkColumnName]
      const url =
        mode === "create"
          ? `/api/mock/${projectId}/${entityName}`
          : `/api/mock/${projectId}/${entityName}/${encodeURIComponent(String(recordPk))}`

      const res = await fetch(url, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const body = (await res.json()) as {
        success?: boolean
        message?: string
        error?: string
      }

      if (!res.ok) {
        const message = body.message ?? body.error ?? "Operation failed."
        setServerError(message)
        toast({
          title: mode === "create" ? "Create failed" : "Update failed",
          description: message,
          variant: "error",
        })
        return
      }

      toast({
        title: mode === "create" ? "Record created" : "Record updated",
        description: `Saved changes to "${entityName}" in PostgreSQL.`,
        variant: "success",
      })
      onSaved()
      onClose()
    } catch {
      setServerError("Network error while saving record.")
      toast({
        title: "Network failure",
        description: "Could not reach the server.",
        variant: "error",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      {serverError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {serverError}
        </div>
      ) : null}

      <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
        {columns.map((col) => {
          const isAutoUuidPk =
            mode === "create" && col.primaryKey && col.logicalType === "uuid"
          const isLockedPk = mode === "edit" && col.primaryKey
          const hasDefault =
            col.defaultValue !== undefined && col.defaultValue !== null
          const isRequired = !col.nullable && !hasDefault && !col.primaryKey

          if (isAutoUuidPk) {
            return (
              <div
                key={col.name}
                className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs"
              >
                <span className="font-mono font-medium">{col.name}</span>
                <Badge variant="outline">Auto-generated UUID PK</Badge>
              </div>
            )
          }

          return (
            <div key={col.name} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor={`field-${col.name}`} className="font-mono text-xs">
                  {col.name}
                </Label>
                <div className="flex flex-wrap items-center gap-1">
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {col.logicalType}
                  </Badge>
                  {col.primaryKey ? (
                    <Badge variant="info" className="text-[10px]">
                      <KeyRound className="size-2.5" />
                      PK (locked)
                    </Badge>
                  ) : isRequired ? (
                    <Badge variant="secondary" className="text-[10px]">
                      required
                    </Badge>
                  ) : (
                    <span className="text-[10px] text-muted-foreground">
                      optional
                    </span>
                  )}
                  {col.references ? (
                    <Badge variant="outline" className="font-mono text-[10px] text-sky-700">
                      <Link2 className="size-2.5" />
                      {col.references.entity}.{col.references.column}
                    </Badge>
                  ) : null}
                </div>
              </div>

              {col.logicalType === "boolean" ? (
                <div className="flex items-center gap-2 pt-0.5">
                  <Switch
                    id={`field-${col.name}`}
                    disabled={isSubmitting || isLockedPk}
                    checked={Boolean(values[col.name])}
                    onCheckedChange={(checked) =>
                      setValues((prev) => ({ ...prev, [col.name]: checked }))
                    }
                  />
                  <span className="font-mono text-xs text-muted-foreground">
                    {values[col.name] ? "true" : "false"}
                  </span>
                </div>
              ) : col.logicalType === "text" || col.logicalType === "json" ? (
                <Textarea
                  id={`field-${col.name}`}
                  rows={3}
                  disabled={isSubmitting || isLockedPk}
                  value={String(values[col.name] ?? "")}
                  placeholder={
                    col.logicalType === "json"
                      ? '{"key": "value"}'
                      : `Enter ${col.name}...`
                  }
                  onChange={(e) => {
                    setValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                    if (fieldErrors[col.name]) {
                      setFieldErrors((prev) => {
                        const next = { ...prev }
                        delete next[col.name]
                        return next
                      })
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors[col.name])}
                  className="min-h-20 font-mono text-xs"
                />
              ) : (
                <Input
                  id={`field-${col.name}`}
                  type={
                    col.logicalType === "integer" ||
                    col.logicalType === "float" ||
                    col.logicalType === "decimal"
                      ? "number"
                      : col.logicalType === "date"
                        ? "date"
                        : "text"
                  }
                  step={
                    col.logicalType === "float" || col.logicalType === "decimal"
                      ? "any"
                      : undefined
                  }
                  disabled={isSubmitting || isLockedPk}
                  value={String(values[col.name] ?? "")}
                  placeholder={
                    col.references
                      ? `UUID from ${col.references.entity}.${col.references.column}`
                      : col.logicalType === "timestamp"
                        ? "2026-12-14T10:30:00Z"
                        : `Enter ${col.name}...`
                  }
                  onChange={(e) => {
                    setValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                    if (fieldErrors[col.name]) {
                      setFieldErrors((prev) => {
                        const next = { ...prev }
                        delete next[col.name]
                        return next
                      })
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors[col.name])}
                  className="font-mono text-xs"
                />
              )}

              {fieldErrors[col.name] ? (
                <p className="text-xs text-destructive">
                  {fieldErrors[col.name]}
                </p>
              ) : null}
            </div>
          )
        })}
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <Spinner size="sm" className="text-primary-foreground" />
          ) : null}
          {isSubmitting
            ? "Saving..."
            : mode === "create"
              ? "Create Record"
              : "Save Changes"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function DynamicRecordFormDialog({
  open,
  onOpenChange,
  mode,
  projectId,
  entityName,
  columns,
  pkColumnName,
  initialRecord,
  onSaved,
}: DynamicRecordFormDialogProps) {
  const formKey = `${mode}-${entityName}-${String(initialRecord?.[pkColumnName] ?? "new")}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Create" : "Edit"}{" "}
            <span className="font-mono">{entityName}</span> Record
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Submit a new record to PostgreSQL via the Phase 5 POST endpoint."
              : "Update permitted fields via the Phase 5 PATCH endpoint."}
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <RecordFormBody
            key={formKey}
            mode={mode}
            projectId={projectId}
            entityName={entityName}
            columns={columns}
            pkColumnName={pkColumnName}
            initialRecord={initialRecord}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
