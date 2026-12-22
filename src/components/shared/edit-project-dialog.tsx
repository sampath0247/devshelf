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
import type { Project } from "@/types/devshelf"

function EditProjectForm({
  project,
  onClose,
}: {
  project: Project
  onClose: () => void
}) {
  const { updateProject } = useProjects()
  const { toast } = useToast()

  const [name, setName] = React.useState(project.name)
  const [description, setDescription] = React.useState(project.description)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [errors, setErrors] = React.useState<{
    name?: string
    description?: string
    form?: string
  }>({})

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
        description: "Please fix the highlighted fields before saving.",
        variant: "error",
      })
      return
    }

    setIsSubmitting(true)
    setErrors({})

    try {
      const updated = await updateProject(project.id, {
        name: name.trim(),
        description: description.trim(),
      })

      toast({
        title: "Project updated",
        description: `"${updated.name}" changes saved to PostgreSQL.`,
        variant: "success",
      })

      onClose()
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to update project."
      setErrors({ form: message })
      toast({
        title: "Could not update project",
        description: message,
        variant: "error",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      {errors.form ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errors.form}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="edit-project-name">Project Name</Label>
        <Input
          id="edit-project-name"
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
        <Label htmlFor="edit-project-description">Description</Label>
        <Textarea
          id="edit-project-description"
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
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <Spinner size="sm" className="text-primary-foreground" />
          ) : null}
          {isSubmitting ? "Saving..." : "Save Changes"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function EditProjectDialog() {
  const { editingProject, setEditingProject } = useProjects()

  return (
    <Dialog
      open={Boolean(editingProject)}
      onOpenChange={(open) => {
        if (!open) setEditingProject(null)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Project</DialogTitle>
          <DialogDescription>
            Update the name or description for{" "}
            <code className="font-mono text-xs">
              {editingProject?.projectKey}
            </code>
            .
          </DialogDescription>
        </DialogHeader>

        {editingProject ? (
          <EditProjectForm
            key={editingProject.id}
            project={editingProject}
            onClose={() => setEditingProject(null)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
