"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { AlertCircle, Layers, LogIn } from "lucide-react"
import { useToast } from "@/components/shared/toast-provider"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"

export default function LoginPage() {
  const router = useRouter()
  const { toast } = useToast()

  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    if (!email.trim() || !password) {
      setError("Enter both your email address and password.")
      return
    }

    setError(null)
    setIsSubmitting(true)

    try {
      const result = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      })

      if (!result || result.error) {
        setError("Invalid email or password.")
        toast({
          title: "Sign-in failed",
          description: "Invalid email or password.",
          variant: "error",
        })
        return
      }

      toast({
        title: "Signed in",
        description: "Welcome back to DevShelf.",
        variant: "success",
      })
      router.replace("/")
      router.refresh()
    } catch {
      setError("Unable to sign in right now. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-12">
      <div className="mb-6 flex items-center gap-2.5 text-lg font-semibold tracking-tight text-foreground">
        <span className="flex size-8 items-center justify-center rounded-lg bg-zinc-950 text-white">
          <Layers className="size-4" />
        </span>
        <span>DevShelf</span>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Sign in to DevShelf</CardTitle>
          <CardDescription>
            Access your PostgreSQL-backed mock API projects, schemas, and
            simulation settings.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                disabled={isSubmitting}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Password</Label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                disabled={isSubmitting}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? (
                <Spinner size="sm" className="text-primary-foreground" />
              ) : (
                <LogIn className="size-4" />
              )}
              {isSubmitting ? "Signing in..." : "Sign In"}
            </Button>
          </CardContent>
        </form>

        <CardFooter className="justify-center border-t border-border/70 pt-4 text-xs text-muted-foreground">
          <span>Don&apos;t have an account?</span>
          <Link
            href="/register"
            className="ml-1.5 font-medium text-foreground underline underline-offset-2"
          >
            Create one
          </Link>
        </CardFooter>
      </Card>
    </div>
  )
}
