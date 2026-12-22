"use client"

import Link from "next/link"
import { Calendar, Globe, KeyRound, Pencil, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { Project } from "@/types/devshelf"

interface ProjectCardProps {
  project: Project
  onEdit?: (project: Project) => void
  onDelete?: (project: Project) => void
  isDeleting?: boolean
}

function formatDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return date.toISOString().slice(0, 10)
}

export function ProjectCard({
  project,
  onEdit,
  onDelete,
  isDeleting = false,
}: ProjectCardProps) {
  return (
    <Card className="flex flex-col justify-between transition-colors hover:border-zinc-300">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="truncate text-base">{project.name}</CardTitle>
            <p className="inline-flex max-w-full items-center gap-1 truncate font-mono text-xs text-muted-foreground">
              <KeyRound className="size-3 shrink-0" />
              <span className="truncate">{project.projectKey}</span>
            </p>
          </div>
          <Badge variant="outline">PostgreSQL</Badge>
        </div>
        <CardDescription className="line-clamp-2 pt-1 text-sm">
          {project.description}
        </CardDescription>
      </CardHeader>

      <CardContent className="pb-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="size-3.5" />
            Created {formatDate(project.createdAt)}
          </span>
        </div>
      </CardContent>

      <CardFooter className="justify-between border-t border-border/70 pt-3">
        <div className="flex items-center gap-1.5">
          <Link href={`/projects/${project.id}`}>
            <Button variant="outline" size="sm">
              <Globe className="size-3.5" />
              API Docs
            </Button>
          </Link>
          <Link href="/data">
            <Button variant="ghost" size="sm">
              Data
            </Button>
          </Link>
        </div>
        <div className="flex items-center gap-1">
          {onEdit ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${project.name}`}
              disabled={isDeleting}
              onClick={() => onEdit(project)}
              className="text-muted-foreground hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${project.name}`}
              disabled={isDeleting}
              onClick={() => onDelete(project)}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
          ) : null}
        </div>
      </CardFooter>
    </Card>
  )
}
