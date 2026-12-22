"use client"

import * as React from "react"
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
import { Textarea } from "@/components/ui/textarea"
import { useProjects } from "@/components/shared/projects-context"
import { useToast } from "@/components/shared/toast-provider"

export function CreateProjectDialog() {
  const { createDialogOpen, setCreateDialogOpen, createProject } = useProjects()
  const { toast } = useToast()

  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [errors, setErrors] = React.useState<{
    name?: string
    description?: string
    form?: string
  }>({})

  const resetForm = () => {
    setName("")
    setDescription("")
    setErrors({})
  }

  const handleOpenChange = (open: boolean) => {
    if (isSubmitting) return
    setCreateDialogOpen(open)
    if (!open) {
      resetForm()
    }
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    const nextErrors: { name?: string; description?: string } = {}
    if (name.trim().length < 3) {
      nextErrors.name = "Project name must be at least 3 characters."
    }
    if (description.trim().length < 10) {
      nextErrors.description = "Description must be at least 10 characters."
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      toast({
        title: "Validation error",
        description: "Please fix the highlighted fields before creating.",
        variant: "error",
      })
      return
    }

    setIsSubmitting(true)
    setErrors({})

    try {
      const created = await createProject({
        name: name.trim(),
        description: description.trim(),
      })

      toast({
        title: "Project created",
        description: `"${created.name}" (${created.projectKey}) saved to PostgreSQL.`,
        variant: "success",
      })

      setCreateDialogOpen(false)
      resetForm()
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create project."
      setErrors({ form: message })
      toast({
        title: "Could not create project",
        description: message,
        variant: "error",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={createDialogOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create New Project</DialogTitle>
          <DialogDescription>
            Create a persistent mock API project in PostgreSQL. A unique{" "}
            <code className="font-mono text-xs">projectKey</code> will be
            generated automatically.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {errors.form ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errors.form}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="project-name">Project Name</Label>
            <Input
              id="project-name"
              placeholder="e.g. Inventory Management API"
              value={name}
              disabled={isSubmitting}
              onChange={(e) => {
                setName(e.target.value)
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }))
              }}
              aria-invalid={Boolean(errors.name)}
            />
            {errors.name ? (
              <p className="text-xs text-destructive">{errors.name}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="project-description">Description</Label>
            <Textarea
              id="project-description"
              placeholder="Describe the entities and endpoints this API provides..."
              value={description}
              disabled={isSubmitting}
              onChange={(e) => {
                setDescription(e.target.value)
                if (errors.description) {
                  setErrors((prev) => ({ ...prev, description: undefined }))
                }
              }}
              aria-invalid={Boolean(errors.description)}
              className="min-h-24"
            />
            {errors.description ? (
              <p className="text-xs text-destructive">{errors.description}</p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <Spinner size="sm" className="text-primary-foreground" />
              ) : null}
              {isSubmitting ? "Creating..." : "Create Project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
