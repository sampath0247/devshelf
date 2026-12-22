"use client"

import * as React from "react"
import {
  AlertTriangle,
  Clock,
  Gauge,
  Info,
  RotateCcw,
  Save,
  ShieldAlert,
} from "lucide-react"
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
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  DEFAULT_SIMULATION_CONFIG,
  isSupportedSimulatedStatus,
  SIMULATED_ERROR_STATUSES,
  simulationConfigSchema,
  type SimulationConfigInput,
} from "@/lib/validation/simulation"

export function SimulationSettingsPanel({ projectId }: { projectId: string }) {
  const { toast } = useToast()

  const [config, setConfig] = React.useState<SimulationConfigInput>(
    DEFAULT_SIMULATION_CONFIG
  )
  const [isLoading, setIsLoading] = React.useState(true)
  const [isSaving, setIsSaving] = React.useState(false)
  const [errors, setErrors] = React.useState<Record<string, string>>({})

  React.useEffect(() => {
    if (!projectId) return
    let cancelled = false

    async function loadConfig() {
      try {
        const res = await fetch(`/api/projects/${projectId}/simulation`, {
          cache: "no-store",
        })
        if (cancelled) return
        if (res.ok) {
          const payload = (await res.json()) as {
            data: SimulationConfigInput
          }
          setConfig({
            latencyEnabled: payload.data.latencyEnabled,
            latencyMinMs: payload.data.latencyMinMs,
            latencyMaxMs: payload.data.latencyMaxMs,
            randomErrorEnabled: payload.data.randomErrorEnabled,
            randomErrorProbability: payload.data.randomErrorProbability,
            randomErrorStatus: payload.data.randomErrorStatus,
            customErrorEnabled: payload.data.customErrorEnabled,
            customErrorStatus: payload.data.customErrorStatus,
            customErrorMessage: payload.data.customErrorMessage,
            rateLimitEnabled: payload.data.rateLimitEnabled,
            rateLimitMaxRequests: payload.data.rateLimitMaxRequests,
            rateLimitWindowSeconds: payload.data.rateLimitWindowSeconds,
          })
        }
      } catch {
        // Keep defaults on error
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    void loadConfig()
    return () => {
      cancelled = true
    }
  }, [projectId])

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()

    const parsed = simulationConfigSchema.safeParse(config)
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] ? String(issue.path[0]) : "_form"
        if (!nextErrors[key]) nextErrors[key] = issue.message
      }
      setErrors(nextErrors)
      toast({
        title: "Invalid simulation settings",
        description: parsed.error.issues[0]?.message ?? "Fix highlighted fields.",
        variant: "error",
      })
      return
    }

    setErrors({})
    setIsSaving(true)

    try {
      const res = await fetch(`/api/projects/${projectId}/simulation`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      })

      const body = (await res.json()) as {
        data?: SimulationConfigInput
        error?: string
        details?: Record<string, string[]>
      }

      if (!res.ok || !body.data) {
        const firstDetail = body.details
          ? Object.values(body.details).flat()[0]
          : undefined
        const message = firstDetail ?? body.error ?? "Failed to save settings."
        toast({ title: "Save failed", description: message, variant: "error" })
        return
      }

      toast({
        title: "Simulation settings saved",
        description: "Updated project behavior rules in PostgreSQL.",
        variant: "success",
      })
    } catch {
      toast({
        title: "Network error",
        description: "Could not save simulation settings.",
        variant: "error",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleReset = async () => {
    setIsSaving(true)
    setErrors({})
    try {
      const res = await fetch(`/api/projects/${projectId}/simulation`, {
        method: "DELETE",
      })
      if (res.ok) {
        setConfig(DEFAULT_SIMULATION_CONFIG)
        toast({
          title: "Simulations reset",
          description: "All behavior simulations disabled and restored to defaults.",
          variant: "info",
        })
      }
    } catch {
      toast({
        title: "Reset failed",
        description: "Could not reset simulation settings.",
        variant: "error",
      })
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex h-48 items-center justify-center">
          <Spinner size="lg" label="Loading simulation configuration..." />
        </CardContent>
      </Card>
    )
  }

  const anyEnabled =
    config.latencyEnabled ||
    config.randomErrorEnabled ||
    config.customErrorEnabled ||
    config.rateLimitEnabled

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
        <div className="flex items-start gap-2.5 text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-foreground" />
          <div>
            <p className="font-medium text-foreground">
              Server-Side Execution Pipeline
            </p>
            <p className="mt-0.5">
              Order: Rate Limit → Custom Error (precedence) → Random Error →
              Latency → Real PostgreSQL CRUD. Simulated errors never mutate
              database records.
            </p>
          </div>
        </div>
        <Badge variant={anyEnabled ? "warning" : "secondary"}>
          {anyEnabled ? "Simulation Active" : "All Disabled"}
        </Badge>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Latency */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4 text-muted-foreground" />
                Network Latency
              </CardTitle>
              <CardDescription>
                Inject non-blocking random delay within a millisecond range.
              </CardDescription>
            </div>
            <Switch
              checked={config.latencyEnabled}
              onCheckedChange={(checked) =>
                setConfig((prev) => ({ ...prev, latencyEnabled: checked }))
              }
              aria-label="Enable latency simulation"
            />
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sim-min-ms">Minimum Delay (ms)</Label>
              <Input
                id="sim-min-ms"
                type="number"
                min={0}
                max={10000}
                value={config.latencyMinMs}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    latencyMinMs: Number(e.target.value),
                  }))
                }
              />
              {errors.latencyMinMs ? (
                <p className="text-xs text-destructive">{errors.latencyMinMs}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sim-max-ms">Maximum Delay (ms)</Label>
              <Input
                id="sim-max-ms"
                type="number"
                min={0}
                max={10000}
                value={config.latencyMaxMs}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    latencyMaxMs: Number(e.target.value),
                  }))
                }
              />
              {errors.latencyMaxMs ? (
                <p className="text-xs text-destructive">{errors.latencyMaxMs}</p>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Rate Limiting */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Gauge className="size-4 text-muted-foreground" />
                Rate Limiting
              </CardTitle>
              <CardDescription>
                Enforce project-wide request quotas backed by PostgreSQL.
              </CardDescription>
            </div>
            <Switch
              checked={config.rateLimitEnabled}
              onCheckedChange={(checked) =>
                setConfig((prev) => ({ ...prev, rateLimitEnabled: checked }))
              }
              aria-label="Enable rate limiting"
            />
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sim-rl-max">Max Requests</Label>
              <Input
                id="sim-rl-max"
                type="number"
                min={1}
                max={10000}
                value={config.rateLimitMaxRequests}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    rateLimitMaxRequests: Number(e.target.value),
                  }))
                }
              />
              {errors.rateLimitMaxRequests ? (
                <p className="text-xs text-destructive">
                  {errors.rateLimitMaxRequests}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sim-rl-window">Time Window (seconds)</Label>
              <Input
                id="sim-rl-window"
                type="number"
                min={1}
                max={3600}
                value={config.rateLimitWindowSeconds}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    rateLimitWindowSeconds: Number(e.target.value),
                  }))
                }
              />
              {errors.rateLimitWindowSeconds ? (
                <p className="text-xs text-destructive">
                  {errors.rateLimitWindowSeconds}
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Random Errors */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="size-4 text-muted-foreground" />
                Random Errors
              </CardTitle>
              <CardDescription>
                Probabilistically fail eligible mock API requests.
              </CardDescription>
            </div>
            <Switch
              checked={config.randomErrorEnabled}
              onCheckedChange={(checked) =>
                setConfig((prev) => ({ ...prev, randomErrorEnabled: checked }))
              }
              aria-label="Enable random error simulation"
            />
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sim-rand-prob">Probability (%)</Label>
              <Input
                id="sim-rand-prob"
                type="number"
                min={0}
                max={100}
                value={config.randomErrorProbability}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    randomErrorProbability: Number(e.target.value),
                  }))
                }
              />
              {errors.randomErrorProbability ? (
                <p className="text-xs text-destructive">
                  {errors.randomErrorProbability}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>HTTP Status Code</Label>
              <Select
                value={String(config.randomErrorStatus)}
                onValueChange={(v) => {
                  const n = Number(v)
                  if (v && isSupportedSimulatedStatus(n)) {
                    setConfig((prev) => ({
                      ...prev,
                      randomErrorStatus: n,
                    }))
                  }
                }}
              >
                <SelectTrigger aria-label="Random error HTTP status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SIMULATED_ERROR_STATUSES.map((code) => (
                    <SelectItem key={code} value={String(code)}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Custom Errors */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="size-4 text-muted-foreground" />
                Custom Error Response
              </CardTitle>
              <CardDescription>
                Force a deterministic HTTP error (takes precedence over random).
              </CardDescription>
            </div>
            <Switch
              checked={config.customErrorEnabled}
              onCheckedChange={(checked) =>
                setConfig((prev) => ({ ...prev, customErrorEnabled: checked }))
              }
              aria-label="Enable custom error simulation"
            />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>HTTP Status Code</Label>
              <Select
                value={String(config.customErrorStatus)}
                onValueChange={(v) => {
                  const n = Number(v)
                  if (v && isSupportedSimulatedStatus(n)) {
                    setConfig((prev) => ({
                      ...prev,
                      customErrorStatus: n,
                    }))
                  }
                }}
              >
                <SelectTrigger aria-label="Custom error HTTP status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SIMULATED_ERROR_STATUSES.map((code) => (
                    <SelectItem key={code} value={String(code)}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sim-custom-msg">Error Message</Label>
              <Textarea
                id="sim-custom-msg"
                rows={2}
                value={config.customErrorMessage}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    customErrorMessage: e.target.value,
                  }))
                }
                className="min-h-16 text-xs"
              />
              {errors.customErrorMessage ? (
                <p className="text-xs text-destructive">
                  {errors.customErrorMessage}
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={isSaving}
          onClick={() => void handleReset()}
        >
          <RotateCcw className="size-4" />
          Reset to Defaults
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? (
            <Spinner size="sm" className="text-primary-foreground" />
          ) : (
            <Save className="size-4" />
          )}
          {isSaving ? "Saving..." : "Save Simulation Settings"}
        </Button>
      </div>
    </form>
  )
}
