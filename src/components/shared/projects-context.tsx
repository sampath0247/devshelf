"use client"

import * as React from "react"
import type { Project } from "@/types/devshelf"

interface CreateProjectInput {
  name: string
  description: string
}

interface UpdateProjectInput {
  name?: string
  description?: string
}

interface ProjectsContextValue {
  projects: Project[]
  isLoading: boolean
  error: string | null
  createDialogOpen: boolean
  setCreateDialogOpen: (open: boolean) => void
  editingProject: Project | null
  setEditingProject: (project: Project | null) => void
  refreshProjects: () => Promise<void>
  createProject: (input: CreateProjectInput) => Promise<Project>
  updateProject: (id: string, input: UpdateProjectInput) => Promise<Project>
  deleteProject: (id: string) => Promise<void>
}

const ProjectsContext = React.createContext<ProjectsContextValue | null>(null)

async function parseErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const payload = (await response.json()) as {
      error?: string
      details?: Record<string, string[]>
    }
    if (payload.details) {
      const firstDetail = Object.values(payload.details).flat()[0]
      if (firstDetail) return firstDetail
    }
    if (payload.error) return payload.error
  } catch {
    // Ignore non-JSON responses
  }
  return fallback
}

export function ProjectsProvider({ children }: { children: React.ReactNode }) {
  const [projects, setProjects] = React.useState<Project[]>([])
  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [error, setError] = React.useState<string | null>(null)
  const [createDialogOpen, setCreateDialogOpen] = React.useState(false)
  const [editingProject, setEditingProject] = React.useState<Project | null>(null)

  const refreshProjects = React.useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await fetch("/api/projects", {
        method: "GET",
        cache: "no-store",
      })
      if (!response.ok) {
        const message = await parseErrorMessage(
          response,
          "Failed to load projects."
        )
        setError(message)
        setProjects([])
        return
      }
      const payload = (await response.json()) as { data: Project[] }
      setProjects(Array.isArray(payload.data) ? payload.data : [])
    } catch {
      setError("Unable to reach the server to load projects.")
      setProjects([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let cancelled = false

    async function loadInitialProjects() {
      try {
        const response = await fetch("/api/projects", {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return

        if (!response.ok) {
          const message = await parseErrorMessage(
            response,
            "Failed to load projects."
          )
          setError(message)
          setProjects([])
          return
        }

        const payload = (await response.json()) as { data: Project[] }
        setProjects(Array.isArray(payload.data) ? payload.data : [])
      } catch {
        if (!cancelled) {
          setError("Unable to reach the server to load projects.")
          setProjects([])
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadInitialProjects()
    return () => {
      cancelled = true
    }
  }, [])

  const createProject = React.useCallback(async (input: CreateProjectInput) => {
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    })

    if (!response.ok) {
      const message = await parseErrorMessage(
        response,
        "Failed to create project."
      )
      throw new Error(message)
    }

    const payload = (await response.json()) as { data: Project }
    setProjects((prev) => [payload.data, ...prev])
    setError(null)
    return payload.data
  }, [])

  const updateProject = React.useCallback(
    async (id: string, input: UpdateProjectInput) => {
      const response = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })

      if (!response.ok) {
        const message = await parseErrorMessage(
          response,
          "Failed to update project."
        )
        throw new Error(message)
      }

      const payload = (await response.json()) as { data: Project }
      setProjects((prev) =>
        prev.map((project) => (project.id === id ? payload.data : project))
      )
      return payload.data
    },
    []
  )

  const deleteProject = React.useCallback(async (id: string) => {
    const response = await fetch(`/api/projects/${id}`, {
      method: "DELETE",
    })

    if (!response.ok) {
      const message = await parseErrorMessage(
        response,
        "Failed to delete project."
      )
      throw new Error(message)
    }

    setProjects((prev) => prev.filter((project) => project.id !== id))
  }, [])

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        isLoading,
        error,
        createDialogOpen,
        setCreateDialogOpen,
        editingProject,
        setEditingProject,
        refreshProjects,
        createProject,
        updateProject,
        deleteProject,
      }}
    >
      {children}
    </ProjectsContext.Provider>
  )
}

export function useProjects() {
  const ctx = React.useContext(ProjectsContext)
  if (!ctx) {
    throw new Error("useProjects must be used within a ProjectsProvider")
  }
  return ctx
}
