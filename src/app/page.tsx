"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertCircle,
  ArrowRight,
  Database,
  FolderKanban,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Webhook,
} from "lucide-react"
import { PageHeading } from "@/components/layout/page-heading"
import { EmptyState } from "@/components/shared/empty-state"
import { ProjectCard } from "@/components/shared/project-card"
import { useProjects } from "@/components/shared/projects-context"
import { StatCard } from "@/components/shared/stat-card"
import { useToast } from "@/components/shared/toast-provider"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import type { Project } from "@/types/devshelf"

export default function DashboardPage() {
  const {
    projects,
    isLoading,
    error,
    setCreateDialogOpen,
    setEditingProject,
    deleteProject,
    refreshProjects,
  } = useProjects()
  const { toast } = useToast()
  const [deletingId, setDeletingId] = React.useState<string | null>(null)

  const totalProjects = projects.length
  const recentProjects = projects.slice(0, 4)

  const handleDelete = async (project: Project) => {
    setDeletingId(project.id)
    try {
      await deleteProject(project.id)
      toast({
        title: "Project deleted",
        description: `"${project.name}" was removed from PostgreSQL.`,
        variant: "info",
      })
    } catch (err) {
      toast({
        title: "Delete failed",
        description:
          err instanceof Error ? err.message : "Could not delete project.",
        variant: "error",
      })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-8">
      <PageHeading
        title="Dashboard"
        description="Overview of your PostgreSQL-backed DevShelf projects and API workspace."
        actions={
          <Button type="button" onClick={() => setCreateDialogOpen(true)}>
            <Plus className="size-4" />
            Create Project
          </Button>
        }
      />

      {/* Statistics */}
      <section
        aria-label="Workspace statistics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <StatCard
          title="Total Projects"
          value={isLoading ? "—" : totalProjects}
          description="Persisted in PostgreSQL"
          icon={FolderKanban}
        />
        <StatCard
          title="Total API Endpoints"
          value={0}
          description="Generated in Phase 3+"
          icon={Webhook}
        />
        <StatCard
          title="Schema Tables"
          value={0}
          description="AI schema generation in Phase 3+"
          icon={Database}
        />
      </section>

      {/* Quick Workflows */}
      <section aria-label="Quick actions" className="grid gap-4 md:grid-cols-2">
        <Card className="transition-colors hover:border-zinc-300">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-start gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
                <Sparkles className="size-4" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-foreground">
                  Schema Generator
                </h2>
                <p className="text-xs text-muted-foreground">
                  Draft database schemas from natural language prompts.
                </p>
              </div>
            </div>
            <Link href="/generator">
              <Button variant="outline" size="sm">
                Open
                <ArrowRight className="size-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="transition-colors hover:border-zinc-300">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-start gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
                <Play className="size-4" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-foreground">
                  API Playground
                </h2>
                <p className="text-xs text-muted-foreground">
                  Test GET, POST, PUT, PATCH, and DELETE requests with sample data.
                </p>
              </div>
            </div>
            <Link href="/playground">
              <Button variant="outline" size="sm">
                Launch
                <ArrowRight className="size-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </section>

      {/* Recent Projects */}
      <section aria-label="Recent projects" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Recent Projects
            </h2>
            <p className="text-xs text-muted-foreground">
              Your most recently created projects from PostgreSQL
            </p>
          </div>
          {projects.length > 0 ? (
            <Link href="/projects">
              <Button variant="ghost" size="sm">
                View all
                <ArrowRight className="size-3.5" />
              </Button>
            </Link>
          ) : null}
        </div>

        {isLoading ? (
          <Card>
            <CardContent className="flex h-44 items-center justify-center">
              <Spinner size="lg" label="Loading projects from PostgreSQL..." />
            </CardContent>
          </Card>
        ) : error ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 px-6 py-10 text-center">
            <AlertCircle className="size-7 text-red-600" />
            <h3 className="mt-3 text-sm font-semibold text-red-900">
              Unable to load projects
            </h3>
            <p className="mt-1 max-w-md text-xs text-red-700">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => void refreshProjects()}
            >
              <RefreshCw className="size-3.5" />
              Retry Connection
            </Button>
          </div>
        ) : recentProjects.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No projects yet"
            description="Create your first project to persist it in PostgreSQL and begin organizing your mock API workspace."
            action={
              <Button type="button" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="size-4" />
                Create Project
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {recentProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                isDeleting={deletingId === project.id}
                onEdit={setEditingProject}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
