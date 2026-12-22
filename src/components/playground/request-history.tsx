"use client"

import { Clock, History, RotateCw, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { RequestHistoryItem } from "@/lib/mock-api/client-helpers"
import type { HttpMethod } from "@/types/devshelf"

const METHOD_BADGE_VARIANT: Record<
  HttpMethod,
  "info" | "success" | "warning" | "secondary" | "destructive"
> = {
  GET: "info",
  POST: "success",
  PUT: "warning",
  PATCH: "secondary",
  DELETE: "destructive",
}

interface RequestHistoryPanelProps {
  history: RequestHistoryItem[]
  isSending: boolean
  onRerun: (item: RequestHistoryItem) => void
  onClear: () => void
}

export function RequestHistoryPanel({
  history,
  isSending,
  onRerun,
  onClear,
}: RequestHistoryPanelProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm">
            <History className="size-4 text-muted-foreground" />
            Request History
          </CardTitle>
          <CardDescription className="text-xs">
            Browser-local history for this project (sensitive headers omitted).
          </CardDescription>
        </div>
        {history.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClear}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
            Clear
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {history.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No requests executed for this project yet.
          </p>
        ) : (
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={METHOD_BADGE_VARIANT[item.method]}>
                      {item.method}
                    </Badge>
                    <code className="truncate font-mono text-xs text-foreground">
                      {item.url}
                    </code>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    <Badge variant={item.ok ? "success" : "destructive"}>
                      {item.statusCode || "ERR"}
                    </Badge>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      {item.responseTimeMs} ms
                    </span>
                    <span>
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSending}
                  onClick={() => onRerun(item)}
                  className="self-start sm:self-auto"
                >
                  <RotateCw className="size-3.5" />
                  Re-run
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
