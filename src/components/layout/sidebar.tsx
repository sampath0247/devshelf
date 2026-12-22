"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Database,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Play,
  Settings,
  Sparkles,
  X,
} from "lucide-react"
import { cn } from "cn"

export const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    label: "Projects",
    href: "/projects",
    icon: FolderKanban,
  },
  {
    label: "Schema Generator",
    href: "/generator",
    icon: Sparkles,
  },
  {
    label: "API Playground",
    href: "/playground",
    icon: Play,
  },
  {
    label: "Data Explorer",
    href: "/data",
    icon: Database,
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
  },
] as const

interface SidebarProps {
  onNavigate?: () => void
  showCloseButton?: boolean
  onClose?: () => void
}

export function Sidebar({
  onNavigate,
  showCloseButton = false,
  onClose,
}: SidebarProps) {
  const pathname = usePathname()

  return (
    <aside className="flex h-full w-64 flex-col border-r border-zinc-800 bg-zinc-950 text-zinc-100">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-zinc-800/80 px-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-white"
        >
          <span className="flex size-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-950">
            <Layers className="size-4" />
          </span>
          <span>DevShelf</span>
        </Link>
        {showCloseButton ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3 py-4">
        <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href)
          const Icon = item.icon

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-zinc-800/90 text-white"
                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
              )}
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  isActive ? "text-white" : "text-zinc-400"
                )}
              />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Phase 1 Footer */}
      <div className="border-t border-zinc-800/80 p-3">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-200">
              Phase 9 · Multi-User Auth
            </span>
            <span className="size-2 rounded-full bg-emerald-400" />
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
            Session-protected workspace with per-user project isolation.
          </p>
        </div>
      </div>
    </aside>
  )
}
