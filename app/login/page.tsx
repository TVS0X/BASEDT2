'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import ThemeToggle from '@/components/ThemeToggle'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [isRegistering, setIsRegistering] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const router = useRouter()
  const supabase = createClient()

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setLoading(true)

    try {
      if (isRegistering) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              username: username,
              display_name: username,
            },
          },
        })
        if (error) {
          setError(error.message)
        } else {
          if (data.session) {
            await supabase.auth.signOut()
            setMessage('Cuenta creada con éxito. Inicia sesión con tu correo y contraseña.')
          } else {
            setMessage(
              'Cuenta creada. Revisa tu correo, confirma tu cuenta y luego inicia sesión.'
            )
          }

          setIsRegistering(false)
          setUsername('')
          setPassword('')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        if (error) setError(error.message)
        else router.push('/')
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `No se pudo conectar con el servidor: ${err.message}`
          : 'No se pudo conectar con el servidor.'
      )
    } finally {
      setLoading(false)
    }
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
          <h1 className="text-center text-3xl font-bold">
            {isRegistering ? 'Crear cuenta en Nidus' : 'Iniciar sesión'}
          </h1>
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

        <form onSubmit={handleAuth} className="space-y-4">
          {isRegistering && (
            <div>
              <label className="mb-1 block text-sm font-medium">Nombre de usuario</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-border bg-muted p-3 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
                placeholder="Usuario"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium">Correo electrónico</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-border bg-muted p-3 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
              placeholder="tu@email.com"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Contraseña</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-border bg-muted p-3 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-foreground py-3 font-bold text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Procesando...' : isRegistering ? 'Registrarse' : 'Entrar'}
          </button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {isRegistering ? '¿Ya tienes una cuenta?' : '¿No tienes cuenta?'}
          <button
            type="button"
            onClick={() => {
              setIsRegistering(!isRegistering)
              setError(null)
              setMessage(null)
            }}
            className="ml-2 font-semibold text-accent hover:underline"
          >
            {isRegistering ? 'Inicia sesión' : 'Regístrate'}
          </button>
        </p>
      </div>
    </div>
  )
}
