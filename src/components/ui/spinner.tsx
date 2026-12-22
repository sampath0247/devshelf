import * as React from "react"
import { Loader2 } from "lucide-react"
import { cn } from "cn"

function Spinner({
  className,
  size = "default",
  label,
}: {
  className?: string
  size?: "sm" | "default" | "lg"
  label?: string
}) {
  const sizeClasses = {
    sm: "size-3.5",
    default: "size-4",
    lg: "size-6",
  }

  return (
    <span
      role="status"
      aria-label={label ?? "Loading"}
      className={cn("inline-flex items-center gap-2 text-muted-foreground", className)}
    >
      <Loader2 className={cn("animate-spin", sizeClasses[size])} />
      {label ? <span className="text-sm">{label}</span> : null}
    </span>
  )
}

export { Spinner }
