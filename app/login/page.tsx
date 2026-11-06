'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'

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
    <div className="flex min-h-screen flex-col items-center justify-center bg-black text-white p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl bg-zinc-900 p-8 border border-zinc-800">
        <h1 className="text-3xl font-bold text-center">
          {isRegistering ? 'Crear cuenta en Nidus' : 'Iniciar sesión'}
        </h1>

        {error && (
          <div className="bg-red-500/10 border border-red-500 text-red-500 p-3 rounded-lg text-sm text-center">
            {error}
          </div>
        )}

        {message && (
          <div className="bg-green-500/10 border border-green-500 text-green-400 p-3 rounded-lg text-sm text-center">
            {message}
          </div>
        )}

        <form onSubmit={handleAuth} className="space-y-4">
          {isRegistering && (
            <div>
              <label className="block text-sm font-medium mb-1">Nombre de usuario</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full p-3 rounded-lg bg-zinc-800 border border-zinc-700 text-white focus:outline-none focus:border-blue-500"
                placeholder="Usuario"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">Correo electrónico</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full p-3 rounded-lg bg-zinc-800 border border-zinc-700 text-white focus:outline-none focus:border-blue-500"
              placeholder="tu@email.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Contraseña</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-3 rounded-lg bg-zinc-800 border border-zinc-700 text-white focus:outline-none focus:border-blue-500"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-white text-black font-bold rounded-full hover:bg-zinc-200 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Procesando...' : isRegistering ? 'Registrarse' : 'Entrar'}
          </button>
        </form>

        <p className="text-center text-sm text-zinc-400">
          {isRegistering ? '¿Ya tienes una cuenta?' : '¿No tienes cuenta?'}
          <button
            type="button"
            onClick={() => {
              setIsRegistering(!isRegistering)
              setError(null)
              setMessage(null)
            }}
            className="ml-2 text-blue-400 hover:underline font-semibold"
          >
            {isRegistering ? 'Inicia sesión' : 'Regístrate'}
          </button>
        </p>
      </div>
    </div>
  )
}