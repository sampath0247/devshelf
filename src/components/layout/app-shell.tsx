"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { SessionProvider, useSession } from "next-auth/react"
import { Lock } from "lucide-react"
import { Header } from "@/components/layout/header"
import { Sidebar } from "@/components/layout/sidebar"
import { CreateProjectDialog } from "@/components/shared/create-project-dialog"
import { EditProjectDialog } from "@/components/shared/edit-project-dialog"
import { ProjectsProvider } from "@/components/shared/projects-context"
import { ToastProvider } from "@/components/shared/toast-provider"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

const PUBLIC_AUTH_PATHS = new Set(["/login", "/register"])

function ProtectedWorkspace({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { status } = useSession()
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  const isAuthPage = PUBLIC_AUTH_PATHS.has(pathname)

  React.useEffect(() => {
    if (!isAuthPage && status === "unauthenticated") {
      router.replace("/login")
    }
  }, [isAuthPage, status, router])

  if (isAuthPage) {
    return <>{children}</>
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50">
        <Spinner size="lg" label="Verifying session..." />
      </div>
    )
  }

  if (status === "unauthenticated") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 text-center">
        <div className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
          <Lock className="size-5" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-foreground">
          Authentication Required
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign in to access your DevShelf projects and workspace.
        </p>
        <Link href="/login" className="mt-4">
          <Button type="button">Go to Sign In</Button>
        </Link>
      </div>
    )
  }

  return (
    <ProjectsProvider>
      <div className="flex min-h-screen bg-zinc-50/70 text-foreground">
        {/* Desktop Sidebar */}
        <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-64">
          <Sidebar />
        </div>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 h-full">
              <Sidebar
                showCloseButton
                onClose={() => setMobileMenuOpen(false)}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </div>
          </div>
        ) : null}

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
          <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>

      <CreateProjectDialog />
      <EditProjectDialog />
    </ProjectsProvider>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ToastProvider>
        <React.Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-zinc-50">
              <Spinner size="lg" />
            </div>
          }
        >
          <ProtectedWorkspace>{children}</ProtectedWorkspace>
        </React.Suspense>
      </ToastProvider>
    </SessionProvider>
  )
}
