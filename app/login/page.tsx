'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import ThemeToggle from '@/components/ThemeToggle'

type Mode = 'login' | 'register' | 'reset'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [mode, setMode] = useState<Mode>('login')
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
      if (mode === 'register') {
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
            setMessage('Cuenta creada. Revisa tu correo, confirma tu cuenta y luego inicia sesión.')
          }
          setMode('login')
          setUsername('')
          setPassword('')
        }
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        })
        if (error) {
          setError(error.message)
        } else {
          setMessage('Te enviamos un enlace para restablecer tu contraseña. Revisa tu correo.')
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

  const title =
    mode === 'register'
      ? 'Crear cuenta en Nidus'
      : mode === 'reset'
        ? 'Restablecer contraseña'
        : 'Iniciar sesión'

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
          <h1 className="text-center text-3xl font-bold">{title}</h1>
          {mode === 'reset' && (
            <p className="text-center text-sm text-muted-foreground">
              Escribe tu correo y te enviaremos un enlace para crear una contraseña nueva.
            </p>
          )}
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
          {mode === 'register' && (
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

          {mode !== 'reset' && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-sm font-medium">Contraseña</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset')
                      setError(null)
                      setMessage(null)
                    }}
                    className="text-sm font-medium text-accent hover:underline"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-border bg-muted p-3 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
                placeholder="••••••••"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-foreground py-3 font-bold text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? 'Procesando...'
              : mode === 'register'
                ? 'Registrarse'
                : mode === 'reset'
                  ? 'Enviar enlace'
                  : 'Entrar'}
          </button>
        </form>

        <div className="space-y-2 text-center text-sm text-muted-foreground">
          {mode === 'reset' ? (
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError(null)
                setMessage(null)
              }}
              className="font-semibold text-accent hover:underline"
            >
              Volver a iniciar sesión
            </button>
          ) : (
            <p>
              {mode === 'register' ? '¿Ya tienes una cuenta?' : '¿No tienes cuenta?'}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'register' ? 'login' : 'register')
                  setError(null)
                  setMessage(null)
                }}
                className="ml-2 font-semibold text-accent hover:underline"
              >
                {mode === 'register' ? 'Inicia sesión' : 'Regístrate'}
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
