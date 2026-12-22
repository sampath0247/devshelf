"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { AlertCircle, Layers, UserPlus } from "lucide-react"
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

export default function RegisterPage() {
  const router = useRouter()
  const { toast } = useToast()

  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    if (name.trim().length < 2) {
      setError("Name must be at least 2 characters.")
      return
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError(
        "Password must be at least 8 characters and include a letter and a number."
      )
      return
    }

    setError(null)
    setIsSubmitting(true)

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        }),
      })

      const body = (await res.json()) as {
        error?: string
        details?: Record<string, string[]>
      }

      if (!res.ok) {
        const firstDetail = body.details
          ? Object.values(body.details).flat()[0]
          : undefined
        setError(firstDetail ?? body.error ?? "Registration failed.")
        return
      }

      const loginResult = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      })

      if (loginResult?.error) {
        toast({
          title: "Account created",
          description: "Please sign in with your new credentials.",
          variant: "success",
        })
        router.replace("/login")
        return
      }

      toast({
        title: "Welcome to DevShelf",
        description: "Your account has been created.",
        variant: "success",
      })
      router.replace("/")
      router.refresh()
    } catch {
      setError("Unable to register right now. Please try again.")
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
          <CardTitle>Create your DevShelf account</CardTitle>
          <CardDescription>
            Each account has isolated projects, schemas, and simulation settings.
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
              <Label htmlFor="reg-name">Full Name</Label>
              <Input
                id="reg-name"
                type="text"
                autoComplete="name"
                placeholder="Alex Rivera"
                value={name}
                disabled={isSubmitting}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-email">Email</Label>
              <Input
                id="reg-email"
                type="email"
                autoComplete="email"
                placeholder="alex@example.com"
                value={email}
                disabled={isSubmitting}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-password">Password</Label>
              <Input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 chars, letters + numbers"
                value={password}
                disabled={isSubmitting}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? (
                <Spinner size="sm" className="text-primary-foreground" />
              ) : (
                <UserPlus className="size-4" />
              )}
              {isSubmitting ? "Creating account..." : "Create Account"}
            </Button>
          </CardContent>
        </form>

        <CardFooter className="justify-center border-t border-border/70 pt-4 text-xs text-muted-foreground">
          <span>Already have an account?</span>
          <Link
            href="/login"
            className="ml-1.5 font-medium text-foreground underline underline-offset-2"
          >
            Sign in
          </Link>
        </CardFooter>
      </Card>
    </div>
  )
}
