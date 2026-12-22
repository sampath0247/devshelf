"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertCircle,
  FolderKanban,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react"
import { PageHeading } from "@/components/layout/page-heading"
import { EmptyState } from "@/components/shared/empty-state"
import { ProjectCard } from "@/components/shared/project-card"
import { useProjects } from "@/components/shared/projects-context"
import { useToast } from "@/components/shared/toast-provider"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { Project } from "@/types/devshelf"

function formatDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return date.toISOString().slice(0, 10)
}

export default function ProjectsPage() {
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

  const [searchQuery, setSearchQuery] = React.useState("")
  const [viewMode, setViewMode] = React.useState<"grid" | "table">("grid")
  const [deletingId, setDeletingId] = React.useState<string | null>(null)

  const filteredProjects = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return projects
    return projects.filter(
      (project) =>
        project.name.toLowerCase().includes(query) ||
        project.description.toLowerCase().includes(query) ||
        project.projectKey.toLowerCase().includes(query)
    )
  }, [projects, searchQuery])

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
    <div className="space-y-6">
      <PageHeading
        title="Projects"
        description="Manage your PostgreSQL-backed mock API projects."
        actions={
          <Button type="button" onClick={() => setCreateDialogOpen(true)}>
            <Plus className="size-4" />
            Create Project
          </Button>
        }
      />

      {/* Search & View Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search projects"
            placeholder="Search by name, key, or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-1 self-end rounded-lg border border-border bg-background p-1 sm:self-auto">
          <Button
            type="button"
            variant={viewMode === "grid" ? "secondary" : "ghost"}
            size="icon-sm"
            aria-label="Card view"
            onClick={() => setViewMode("grid")}
          >
            <LayoutGrid className="size-4" />
          </Button>
          <Button
            type="button"
            variant={viewMode === "table" ? "secondary" : "ghost"}
            size="icon-sm"
            aria-label="Table view"
            onClick={() => setViewMode("table")}
          >
            <List className="size-4" />
          </Button>
        </div>
      </div>

      {/* Results */}
      {isLoading ? (
        <Card>
          <CardContent className="flex h-52 items-center justify-center">
            <Spinner size="lg" label="Loading projects from PostgreSQL..." />
          </CardContent>
        </Card>
      ) : error ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 px-6 py-12 text-center">
          <AlertCircle className="size-8 text-red-600" />
          <h3 className="mt-3 text-base font-semibold text-red-900">
            Database connection error
          </h3>
          <p className="mt-1 max-w-md text-sm text-red-700">{error}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => void refreshProjects()}
          >
            <RefreshCw className="size-3.5" />
            Retry
          </Button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={
            projects.length === 0
              ? "No projects in database"
              : "No matching projects"
          }
          description={
            projects.length === 0
              ? "Create your first project to persist it in PostgreSQL."
              : "Try adjusting your search query."
          }
          action={
            projects.length === 0 ? (
              <Button type="button" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="size-4" />
                Create Project
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSearchQuery("")}
              >
                Clear Search
              </Button>
            )
          }
        />
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              isDeleting={deletingId === project.id}
              onEdit={setEditingProject}
              onDelete={handleDelete}
            />
          ))}
        </div>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>Project Key</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.map((project) => (
                <TableRow key={project.id}>
                  <TableCell>
                    <div className="max-w-sm space-y-0.5">
                      <p className="font-medium text-foreground">
                        {project.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {project.description}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {project.projectKey}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(project.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Link href={`/projects/${project.id}`}>
                        <Button variant="ghost" size="sm">
                          API Docs
                        </Button>
                      </Link>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${project.name}`}
                        disabled={deletingId === project.id}
                        onClick={() => setEditingProject(project)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${project.name}`}
                        disabled={deletingId === project.id}
                        onClick={() => handleDelete(project)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
