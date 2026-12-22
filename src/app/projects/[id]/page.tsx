"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  Database,
  Globe,
  KeyRound,
  Sliders,
  Sparkles,
} from "lucide-react"
import { PageHeading } from "@/components/layout/page-heading"
import { ApiDocsViewer } from "@/components/shared/api-docs-viewer"
import { SimulationSettingsPanel } from "@/components/shared/simulation-settings-panel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { GeneratedDatabaseSummary, Project } from "@/types/devshelf"

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>()
  const projectId = params.id

  const [project, setProject] = React.useState<Project | null>(null)
  const [database, setDatabase] =
    React.useState<GeneratedDatabaseSummary | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!projectId) return
    let cancelled = false

    async function loadProjectAndApi() {
      try {
        const [projRes, dbRes] = await Promise.all([
          fetch(`/api/projects/${projectId}`, { cache: "no-store" }),
          fetch(`/api/projects/${projectId}/database`, { cache: "no-store" }),
        ])
        if (cancelled) return

        if (!projRes.ok) {
          const errBody = (await projRes.json()) as { error?: string }
          setError(errBody.error ?? "Project not found.")
          return
        }

        const projPayload = (await projRes.json()) as { data: Project }
        setProject(projPayload.data)

        if (dbRes.ok) {
          const dbPayload = (await dbRes.json()) as {
            data: GeneratedDatabaseSummary
          }
          setDatabase(dbPayload.data)
        }
      } catch {
        if (!cancelled) {
          setError("Failed to load project details.")
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadProjectAndApi()
    return () => {
      cancelled = true
    }
  }, [projectId])

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex h-64 items-center justify-center">
          <Spinner size="lg" label="Loading project & API documentation..." />
        </CardContent>
      </Card>
    )
  }

  if (error || !project) {
    return (
      <div className="space-y-4">
        <Link href="/projects">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="size-4" />
            Back to Projects
          </Button>
        </Link>
        <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 px-6 py-12 text-center">
          <AlertCircle className="size-8 text-red-600" />
          <h2 className="mt-3 text-base font-semibold text-red-900">
            Could not load project
          </h2>
          <p className="mt-1 text-sm text-red-700">{error ?? "Not found."}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/projects">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="size-4" />
            Back to Projects
          </Button>
        </Link>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-mono text-xs">
            <KeyRound className="size-3" />
            {project.projectKey}
          </Badge>
        </div>
      </div>

      <PageHeading
        title={project.name}
        description={project.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/generator">
              <Button variant="outline" size="sm">
                <Sparkles className="size-3.5" />
                Schema Generator
              </Button>
            </Link>
            <Link href="/data">
              <Button variant="outline" size="sm">
                <Database className="size-3.5" />
                Database Explorer
              </Button>
            </Link>
          </div>
        }
      />

      <Tabs defaultValue="docs">
        <TabsList>
          <TabsTrigger value="docs">
            <Globe className="size-3.5" />
            API Documentation
          </TabsTrigger>
          <TabsTrigger value="simulation">
            <Sliders className="size-3.5" />
            Behavior Simulation
          </TabsTrigger>
        </TabsList>

        <TabsContent value="docs" className="pt-2">
          {database ? (
            <ApiDocsViewer projectId={project.id} database={database} />
          ) : null}
        </TabsContent>

        <TabsContent value="simulation" className="pt-2">
          <SimulationSettingsPanel projectId={project.id} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
