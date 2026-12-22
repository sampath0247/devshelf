"use client"

import * as React from "react"
import { Save } from "lucide-react"
import { PageHeading } from "@/components/layout/page-heading"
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
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"

export default function SettingsPage() {
  const { toast } = useToast()

  const [workspaceName, setWorkspaceName] = React.useState("DevShelf Studio")
  const [defaultPrefix, setDefaultPrefix] = React.useState("/api/v1")
  const [contactEmail, setContactEmail] = React.useState("team@devshelf.dev")
  const [themePreference, setThemePreference] = React.useState("light-workspace")
  const [compactTables, setCompactTables] = React.useState(false)
  const [lineNumbers, setLineNumbers] = React.useState(true)
  const [requireApiKey, setRequireApiKey] = React.useState(false)
  const [errors, setErrors] = React.useState<{
    workspaceName?: string
    contactEmail?: string
    defaultPrefix?: string
  }>({})

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault()

    const nextErrors: {
      workspaceName?: string
      contactEmail?: string
      defaultPrefix?: string
    } = {}

    if (workspaceName.trim().length < 2) {
      nextErrors.workspaceName = "Workspace name must be at least 2 characters."
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      nextErrors.contactEmail = "Enter a valid email address."
    }
    if (!defaultPrefix.trim().startsWith("/")) {
      nextErrors.defaultPrefix = "Base path must start with '/'."
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      toast({
        title: "Validation error",
        description: "Please fix the highlighted settings fields.",
        variant: "error",
      })
      return
    }

    setErrors({})
    toast({
      title: "Preferences saved (session)",
      description: "Settings updated locally for Phase 1 UI preview.",
      variant: "success",
    })
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Settings"
        description="Configure your workspace defaults, API sandbox placeholders, and appearance."
      />

      <form onSubmit={handleSave} className="space-y-6">
        {/* General Settings */}
        <Card>
          <CardHeader>
            <CardTitle>General Application Settings</CardTitle>
            <CardDescription>
              Basic workspace identity and default route conventions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="workspace-name">Workspace Name</Label>
                <Input
                  id="workspace-name"
                  value={workspaceName}
                  onChange={(e) => {
                    setWorkspaceName(e.target.value)
                    if (errors.workspaceName) {
                      setErrors((prev) => ({ ...prev, workspaceName: undefined }))
                    }
                  }}
                  aria-invalid={Boolean(errors.workspaceName)}
                />
                {errors.workspaceName ? (
                  <p className="text-xs text-destructive">{errors.workspaceName}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contact-email">Notification Email</Label>
                <Input
                  id="contact-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => {
                    setContactEmail(e.target.value)
                    if (errors.contactEmail) {
                      setErrors((prev) => ({ ...prev, contactEmail: undefined }))
                    }
                  }}
                  aria-invalid={Boolean(errors.contactEmail)}
                />
                {errors.contactEmail ? (
                  <p className="text-xs text-destructive">{errors.contactEmail}</p>
                ) : null}
              </div>
            </div>

            <div className="max-w-sm space-y-1.5">
              <Label htmlFor="default-prefix">Default API Base Path</Label>
              <Input
                id="default-prefix"
                value={defaultPrefix}
                onChange={(e) => {
                  setDefaultPrefix(e.target.value)
                  if (errors.defaultPrefix) {
                    setErrors((prev) => ({ ...prev, defaultPrefix: undefined }))
                  }
                }}
                aria-invalid={Boolean(errors.defaultPrefix)}
                className="font-mono text-sm"
              />
              {errors.defaultPrefix ? (
                <p className="text-xs text-destructive">{errors.defaultPrefix}</p>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* API Configuration Placeholder */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>API Configuration</CardTitle>
                <CardDescription>
                  Runtime and AI integration settings (configured in Phase 2+).
                </CardDescription>
              </div>
              <Badge variant="warning">Placeholder</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  Require Mock API Key Header
                </p>
                <p className="text-xs text-muted-foreground">
                  Enforce an <code className="font-mono">x-devshelf-key</code>{" "}
                  header on generated sandbox endpoints.
                </p>
              </div>
              <Switch
                checked={requireApiKey}
                onCheckedChange={setRequireApiKey}
                aria-label="Require mock API key header"
              />
            </div>

            <Separator />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground">
                    AI Schema Engine (Ollama / Hosted)
                  </span>
                  <Badge variant="secondary">Phase 3</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Server-side provider configured via environment variables.
                </p>
              </div>

              <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground">
                    PostgreSQL + Drizzle ORM
                  </span>
                  <Badge variant="secondary">Phase 2</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Database persistence will connect in the next phase.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Appearance Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>Appearance Preferences</CardTitle>
            <CardDescription>
              Customize workspace layout density and editor presentation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-w-xs space-y-1.5">
              <Label>Workspace Theme</Label>
              <Select
                value={themePreference}
                onValueChange={(value) => {
                  if (value) setThemePreference(value)
                }}
              >
                <SelectTrigger aria-label="Workspace theme">
                  <SelectValue>
                    {(value: string | null) =>
                      value === "system"
                        ? "System Preference"
                        : "Dark Sidebar + Light Workspace (Default)"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="light-workspace">
                    Dark Sidebar + Light Workspace (Default)
                  </SelectItem>
                  <SelectItem value="system">System Preference</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  Compact Data Tables
                </p>
                <p className="text-xs text-muted-foreground">
                  Use tighter vertical padding in Data Explorer and Projects
                  tables.
                </p>
              </div>
              <Switch
                checked={compactTables}
                onCheckedChange={setCompactTables}
                aria-label="Compact data tables"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  Format JSON Responses
                </p>
                <p className="text-xs text-muted-foreground">
                  Automatically pretty-print JSON payloads in the API Playground.
                </p>
              </div>
              <Switch
                checked={lineNumbers}
                onCheckedChange={setLineNumbers}
                aria-label="Format JSON responses"
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit">
            <Save className="size-4" />
            Save Preferences
          </Button>
        </div>
      </form>
    </div>
  )
}
