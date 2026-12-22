"use client"

import { usePathname } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import { LogOut, Menu, Plus, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { NAV_ITEMS } from "@/components/layout/sidebar"
import { useProjects } from "@/components/shared/projects-context"

interface HeaderProps {
  onOpenMobileMenu: () => void
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const pathname = usePathname()
  const { data: session } = useSession()
  const { setCreateDialogOpen } = useProjects()

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? NAV_ITEMS[0]

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden"
        >
          <Menu className="size-4" />
        </Button>

        <div className="flex items-center gap-2 text-sm">
          <span className="hidden text-muted-foreground sm:inline">
            DevShelf
          </span>
          <span className="hidden text-muted-foreground/50 sm:inline">/</span>
          <span className="font-medium text-foreground">
            {currentNav.label}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {session?.user ? (
          <div className="hidden items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground sm:inline-flex">
            <User className="size-3.5" />
            <span className="max-w-40 truncate">{session.user.email}</span>
          </div>
        ) : null}

        <Button
          type="button"
          size="sm"
          onClick={() => setCreateDialogOpen(true)}
        >
          <Plus className="size-3.5" />
          <span className="hidden sm:inline">New Project</span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Sign out"
          onClick={() => void signOut({ callbackUrl: "/login" })}
          className="text-muted-foreground hover:text-foreground"
        >
          <LogOut className="size-3.5" />
          <span className="hidden sm:inline">Logout</span>
        </Button>
      </div>
    </header>
  )
}
