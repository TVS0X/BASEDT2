'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import ThemeToggle from '@/components/ThemeToggle'

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(true)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const checkSession = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      setReady(Boolean(user))
      setChecking(false)
    }

    checkSession()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }

    if (password !== confirm) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }

    setMessage('Contraseña actualizada. Ya puedes entrar a tu cuenta.')
    setPassword('')
    setConfirm('')
    window.setTimeout(() => router.push('/'), 1200)
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background p-4 text-foreground">
      <div className="absolute right-4 top-4">
        <ThemeToggle compact />
      </div>

      <div className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-surface p-8">
        <div className="flex flex-col items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-lg font-black text-accent-foreground">
            N
          </span>
          <h1 className="text-center text-3xl font-bold">Nueva contraseña</h1>
          <p className="text-center text-sm text-muted-foreground">
            Elige una contraseña nueva para tu cuenta.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500 bg-red-500/10 p-3 text-center text-sm text-red-500">
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-lg border border-green-500 bg-green-500/10 p-3 text-center text-sm text-green-600 dark:text-green-400">
            {message}
          </div>
        )}

        {checking ? (
          <p className="text-center text-sm text-muted-foreground">Verificando enlace...</p>
        ) : !ready ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">
              Este enlace no es válido o ya expiró. Pide uno nuevo desde la pantalla de inicio de
              sesión.
            </p>
            <button
              type="button"
              onClick={() => router.push('/login')}
              className="w-full rounded-full bg-foreground py-3 font-bold text-background transition hover:opacity-90"
            >
              Ir a iniciar sesión
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Nueva contraseña</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-border bg-muted p-3 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
                placeholder="••••••••"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">Confirmar contraseña</label>
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-lg border border-border bg-muted p-3 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-foreground py-3 font-bold text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? 'Guardando...' : 'Guardar contraseña'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
