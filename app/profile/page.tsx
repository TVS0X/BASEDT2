'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

interface Profile {
  id: string
  username: string
  display_name: string
  bio: string | null
  avatar_url: string | null
}

interface Tweet {
  id: string
  content: string
  created_at: string
  likes: { user_id: string }[]
  retweets: { user_id: string }[]
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [myTweets, setMyTweets] = useState<Tweet[]>([])
  const [isEditing, setIsEditing] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [loading, setLoading] = useState(true)

  const router = useRouter()
  const supabase = createClient()

  const loadProfileData = async () => {
    // 1. Obtener usuario actual
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }

    // 2. Obtener datos del perfil
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (profileData) {
      setProfile(profileData)
      setDisplayName(profileData.display_name || profileData.username)
      setBio(profileData.bio || '')
    }

    // 3. Obtener tweets del usuario
    const { data: tweetsData } = await supabase
      .from('tweets')
      .select(
        `
        id,
        content,
        created_at,
        likes (user_id),
        retweets (user_id)
      `
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (tweetsData) {
      setMyTweets(tweetsData as unknown as Tweet[])
    }

    setLoading(false)
  }

  useEffect(() => {
    const init = async () => {
      await loadProfileData()
    }
    init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: displayName,
        bio: bio || null,
      })
      .eq('id', profile.id)

    if (error) {
      alert('Error al actualizar perfil: ' + error.message)
    } else {
      setIsEditing(false)
      loadProfileData()
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-zinc-400">Cargando perfil...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white flex justify-center">
      <div className="w-full max-w-2xl border-x border-zinc-800 min-h-screen">
        {/* Encabezado con navegación de regreso */}
        <header className="sticky top-0 z-10 bg-black/80 backdrop-blur-md border-b border-zinc-800 p-4 flex items-center space-x-4">
          <Link href="/" className="p-2 hover:bg-zinc-800 rounded-full transition">
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
            </svg>
          </Link>
          <div>
            <h1 className="text-xl font-bold">
              {profile?.display_name || profile?.username}
            </h1>
            <p className="text-xs text-zinc-500">{myTweets.length} Publicaciones</p>
          </div>
        </header>

        {/* Banner e información del usuario */}
        <div className="border-b border-zinc-800 pb-4">
          <div className="h-32 bg-zinc-800 w-full"></div>
          <div className="px-4 flex justify-between items-end -mt-12 mb-4">
            <div className="w-24 h-24 rounded-full bg-zinc-900 border-4 border-black flex items-center justify-center text-3xl font-bold">
              {profile?.username?.[0]?.toUpperCase()}
            </div>
            <button
              onClick={() => setIsEditing(!isEditing)}
              className="border border-zinc-600 hover:bg-zinc-800 font-bold px-4 py-1.5 rounded-full text-sm transition"
            >
              {isEditing ? 'Cancelar' : 'Editar perfil'}
            </button>
          </div>

          {/* Formulario de Edición */}
          {isEditing ? (
            <form onSubmit={handleUpdateProfile} className="px-4 space-y-3">
              <div>
                <label className="text-xs text-zinc-400">Nombre público</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={50}
                  required
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Biografía</label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={160}
                  rows={2}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>
              <button
                type="submit"
                className="bg-white text-black font-bold px-4 py-1.5 rounded-full text-sm hover:bg-zinc-200 transition"
              >
                Guardar cambios
              </button>
            </form>
          ) : (
            <div className="px-4">
              <h2 className="text-xl font-bold">{profile?.display_name}</h2>
              <p className="text-zinc-500 text-sm">@{profile?.username}</p>
              {profile?.bio && <p className="mt-3 text-zinc-200 text-sm">{profile.bio}</p>}
            </div>
          )}
        </div>

        {/* Publicaciones del usuario */}
        <div>
          <h3 className="p-4 font-bold border-b border-zinc-800 text-zinc-400 text-sm">
            Tus publicaciones
          </h3>
          {myTweets.length === 0 ? (
            <p className="p-8 text-center text-zinc-500">Aún no has publicado nada.</p>
          ) : (
            myTweets.map((tweet) => (
              <div
                key={tweet.id}
                className="p-4 border-b border-zinc-800 hover:bg-zinc-950/50 transition"
              >
                <div className="flex space-x-3">
                  <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-zinc-300">
                    {profile?.username?.[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold">{profile?.display_name}</span>
                      <span className="text-zinc-500 text-sm">@{profile?.username}</span>
                      <span className="text-zinc-600 text-sm">·</span>
                      <span className="text-zinc-500 text-sm">
                        {new Date(tweet.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-zinc-200 whitespace-pre-line">{tweet.content}</p>
                    <div className="flex space-x-8 mt-3 text-zinc-500 text-sm">
                      <span className="flex items-center space-x-1">
                        <span>🔄</span> <span>{tweet.retweets?.length || 0}</span>
                      </span>
                      <span className="flex items-center space-x-1">
                        <span>❤️</span> <span>{tweet.likes?.length || 0}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
