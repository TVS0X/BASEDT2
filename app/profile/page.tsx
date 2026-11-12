'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import TweetCard, { type TweetData } from '@/components/TweetCard'
import { formatDate, formatWebsite } from '@/lib/format'

interface Profile {
  id: string
  username: string
  display_name: string
  bio: string | null
  avatar_url: string | null
  header_url: string | null
  location: string | null
  website: string | null
  birth_date: string | null
  created_at: string
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [myTweets, setMyTweets] = useState<TweetData[]>([])
  const [followers, setFollowers] = useState(0)
  const [following, setFollowing] = useState(0)
  const [isEditing, setIsEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  // Campos del formulario
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [headerUrl, setHeaderUrl] = useState('')
  const [location, setLocation] = useState('')
  const [website, setWebsite] = useState('')
  const [birthDate, setBirthDate] = useState('')

  const router = useRouter()
  const supabase = createClient()

  const fillForm = (data: Profile) => {
    setDisplayName(data.display_name || data.username)
    setBio(data.bio || '')
    setAvatarUrl(data.avatar_url || '')
    setHeaderUrl(data.header_url || '')
    setLocation(data.location || '')
    setWebsite(data.website || '')
    setBirthDate(data.birth_date || '')
  }

  const loadTweets = async (currentUserId: string) => {
    const { data: tweetsData } = await supabase
      .from('tweets')
      .select(
        `
        id,
        content,
        created_at,
        user_id,
        profiles:user_id (
          username,
          display_name,
          avatar_url
        ),
        likes (user_id),
        retweets (user_id),
        bookmarks (user_id)
      `
      )
      .eq('user_id', currentUserId)
      .order('created_at', { ascending: false })

    if (tweetsData) {
      setMyTweets(tweetsData as unknown as TweetData[])
    }
  }

  const loadProfileData = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (profileData) {
      const data = profileData as Profile
      setProfile(data)
      fillForm(data)
    }

    const [{ count: followersCount }, { count: followingCount }] = await Promise.all([
      supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_id', user.id),
      supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('follower_id', user.id),
    ])

    setFollowers(followersCount ?? 0)
    setFollowing(followingCount ?? 0)

    await loadTweets(user.id)
    setLoading(false)
  }

  useEffect(() => {
    const init = async () => {
      await loadProfileData()
    }
    init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const startEditing = () => {
    if (profile) fillForm(profile)
    setErrorMessage('')
    setIsEditing(true)
  }

  const cancelEditing = () => {
    if (profile) fillForm(profile)
    setErrorMessage('')
    setIsEditing(false)
  }

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    setSaving(true)
    setErrorMessage('')

    const cleanWebsite = website.trim()

    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim(),
        bio: bio.trim() || null,
        avatar_url: avatarUrl.trim() || null,
        header_url: headerUrl.trim() || null,
        location: location.trim() || null,
        website: cleanWebsite ? formatWebsite(cleanWebsite) : null,
        birth_date: birthDate || null,
      })
      .eq('id', profile.id)

    setSaving(false)

    if (error) {
      setErrorMessage('No se pudo guardar: ' + error.message)
      return
    }

    setIsEditing(false)
    await loadProfileData()
  }

  const handleToggleLike = async (tweetId: string, isLiked: boolean) => {
    if (!profile) return

    if (isLiked) {
      await supabase
        .from('likes')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', profile.id)
    } else {
      await supabase.from('likes').insert([{ tweet_id: tweetId, user_id: profile.id }])
    }

    loadTweets(profile.id)
  }

  const handleToggleRetweet = async (tweetId: string, isRetweeted: boolean) => {
    if (!profile) return

    if (isRetweeted) {
      await supabase
        .from('retweets')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', profile.id)
    } else {
      await supabase.from('retweets').insert([{ tweet_id: tweetId, user_id: profile.id }])
    }

    loadTweets(profile.id)
  }

  const handleToggleBookmark = async (tweetId: string, isBookmarked: boolean) => {
    if (!profile) return

    if (isBookmarked) {
      await supabase
        .from('bookmarks')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', profile.id)
    } else {
      await supabase.from('bookmarks').insert([{ tweet_id: tweetId, user_id: profile.id }])
    }

    loadTweets(profile.id)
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
          <div className="h-32 w-full bg-zinc-800 overflow-hidden">
            {profile?.header_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.header_url}
                alt="Portada del perfil"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-r from-blue-900 via-zinc-800 to-zinc-900" />
            )}
          </div>
          <div className="px-4 flex justify-between items-end -mt-12 mb-4">
            <div className="w-24 h-24 rounded-full bg-zinc-900 border-4 border-black flex items-center justify-center text-3xl font-bold overflow-hidden">
              {profile?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt={profile.display_name || profile.username}
                  className="w-full h-full object-cover"
                />
              ) : (
                profile?.username?.[0]?.toUpperCase()
              )}
            </div>
            <div className="flex items-center space-x-2">
              {profile?.username && (
                <Link
                  href={`/profile/${profile.username}`}
                  className="border border-zinc-700 hover:bg-zinc-800 font-semibold px-4 py-1.5 rounded-full text-sm transition"
                >
                  Ver perfil público
                </Link>
              )}
              <button
                onClick={isEditing ? cancelEditing : startEditing}
                className="border border-zinc-600 hover:bg-zinc-800 font-bold px-4 py-1.5 rounded-full text-sm transition"
              >
                {isEditing ? 'Cancelar' : 'Editar perfil'}
              </button>
            </div>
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
                  rows={3}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400">URL del avatar</label>
                  <input
                    type="url"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">URL de la portada</label>
                  <input
                    type="url"
                    value={headerUrl}
                    onChange={(e) => setHeaderUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Ubicación</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    maxLength={100}
                    placeholder="Ciudad, país"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Sitio web</label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    maxLength={255}
                    placeholder="tusitio.com"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Fecha de nacimiento</label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Usuario (no editable)</label>
                  <input
                    type="text"
                    value={profile?.username ?? ''}
                    disabled
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-2 text-zinc-500 cursor-not-allowed"
                  />
                </div>
              </div>

              {errorMessage && <p className="text-sm text-red-400">{errorMessage}</p>}

              <button
                type="submit"
                disabled={saving}
                className="bg-white text-black font-bold px-4 py-1.5 rounded-full text-sm hover:bg-zinc-200 transition disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </form>
          ) : (
            <div className="px-4">
              <h2 className="text-xl font-bold">{profile?.display_name}</h2>
              <p className="text-zinc-500 text-sm">@{profile?.username}</p>

              {profile?.bio && <p className="mt-3 text-zinc-200 text-sm">{profile.bio}</p>}

              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-sm text-zinc-500">
                {profile?.location && <span>📍 {profile.location}</span>}
                {profile?.website && (
                  <a
                    href={formatWebsite(profile.website)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-400 hover:underline"
                  >
                    🔗 {profile.website.replace(/^https?:\/\//i, '')}
                  </a>
                )}
                {profile?.birth_date && (
                  <span>
                    🎂{' '}
                    {formatDate(`${profile.birth_date}T00:00:00`, {
                      day: 'numeric',
                      month: 'long',
                    })}
                  </span>
                )}
                {profile?.created_at && (
                  <span>
                    📅 Se unió en{' '}
                    {formatDate(profile.created_at, { month: 'long', year: 'numeric' })}
                  </span>
                )}
              </div>

              <div className="flex space-x-5 mt-3 text-sm">
                <span>
                  <strong className="text-white">{following}</strong>{' '}
                  <span className="text-zinc-500">Siguiendo</span>
                </span>
                <span>
                  <strong className="text-white">{followers}</strong>{' '}
                  <span className="text-zinc-500">Seguidores</span>
                </span>
              </div>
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
              <TweetCard
                key={tweet.id}
                tweet={tweet}
                currentUserId={profile?.id}
                onToggleLike={handleToggleLike}
                onToggleRetweet={handleToggleRetweet}
                onToggleBookmark={handleToggleBookmark}
              />
            ))
          )}
        </div>
      </div>
    </div>
  )
}
