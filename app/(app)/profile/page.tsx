'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import TweetCard, { type TweetData } from '@/components/TweetCard'
import TweetSkeleton from '@/components/TweetSkeleton'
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
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [uploadingHeader, setUploadingHeader] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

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

  const loadTweets = async (
    currentUserId: string,
    profileInfo?: { username: string; display_name: string }
  ) => {
    const tweetSelect = `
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
        bookmarks (user_id),
        tweet_media (id, media_url, media_type, alt_text),
          replies(count),
          tweet_views(count)
      `

    const [{ data: tweetsData }, { data: repostData }] = await Promise.all([
      supabase
        .from('tweets')
        .select(tweetSelect)
        .eq('user_id', currentUserId)
        .order('created_at', { ascending: false }),
      supabase
        .from('retweets')
        .select(`created_at, tweets (${tweetSelect})`)
        .eq('user_id', currentUserId)
        .order('created_at', { ascending: false }),
    ])

    const own = (tweetsData ?? []) as unknown as TweetData[]
    const reposts = ((repostData ?? []) as unknown as {
      created_at: string
      tweets: TweetData | TweetData[] | null
    }[])
      .map((row) => {
        const tweet = Array.isArray(row.tweets) ? row.tweets[0] ?? null : row.tweets
        if (!tweet) return null
        return {
          ...tweet,
          reposted_by: profileInfo ?? { username: '', display_name: '' },
          reposted_at: row.created_at,
        } as TweetData
      })
      .filter((tweet): tweet is TweetData => Boolean(tweet))

    const merged = [...own, ...reposts].sort((a, b) => {
      const dateA = new Date(a.reposted_at ?? a.created_at).getTime()
      const dateB = new Date(b.reposted_at ?? b.created_at).getTime()
      return dateB - dateA
    })

    setMyTweets(merged)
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

    await loadTweets(user.id, {
      username: profileData?.username ?? '',
      display_name: profileData?.display_name ?? '',
    })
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

  const uploadImage = async (
    file: File,
    bucket: 'avatars' | 'headers',
    onStart: (value: boolean) => void
  ) => {
    if (!profile) return

    onStart(true)
    setErrorMessage('')

    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `${profile.id}/${Date.now()}.${ext}`
    const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, {
      upsert: true,
      cacheControl: '3600',
    })

    if (uploadError) {
      setErrorMessage('No se pudo subir la imagen: ' + uploadError.message)
      onStart(false)
      return
    }

    const { data } = supabase.storage.from(bucket).getPublicUrl(path)
    if (bucket === 'avatars') setAvatarUrl(data.publicUrl)
    if (bucket === 'headers') setHeaderUrl(data.publicUrl)
    onStart(false)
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

  const patchTweet = (tweetId: string, patch: (tweet: TweetData) => TweetData) => {
    setMyTweets((current) =>
      current.map((tweet) => (tweet.id === tweetId ? patch(tweet) : tweet))
    )
  }

  const toggleLikeState = (tweetId: string, userId: string, active: boolean) => {
    patchTweet(tweetId, (tweet) => ({
      ...tweet,
      likes: active
        ? [...(tweet.likes ?? []), { user_id: userId }]
        : (tweet.likes ?? []).filter((like) => like.user_id !== userId),
    }))
  }

  const toggleRetweetState = (tweetId: string, userId: string, active: boolean) => {
    patchTweet(tweetId, (tweet) => ({
      ...tweet,
      retweets: active
        ? [...(tweet.retweets ?? []), { user_id: userId }]
        : (tweet.retweets ?? []).filter((retweet) => retweet.user_id !== userId),
    }))
  }

  const toggleBookmarkState = (tweetId: string, userId: string, active: boolean) => {
    patchTweet(tweetId, (tweet) => ({
      ...tweet,
      bookmarks: active
        ? [...(tweet.bookmarks ?? []), { user_id: userId }]
        : (tweet.bookmarks ?? []).filter((bookmark) => bookmark.user_id !== userId),
    }))
  }

  const handleToggleLike = async (tweetId: string, isLiked: boolean) => {
    if (!profile) return
    const next = !isLiked
    toggleLikeState(tweetId, profile.id, next)

    const { error } = next
      ? await supabase.from('likes').insert([{ tweet_id: tweetId, user_id: profile.id }])
      : await supabase
          .from('likes')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', profile.id)

    if (error) toggleLikeState(tweetId, profile.id, isLiked)
  }

  const handleToggleRetweet = async (tweetId: string, isRetweeted: boolean) => {
    if (!profile) return
    const next = !isRetweeted
    toggleRetweetState(tweetId, profile.id, next)

    const { error } = next
      ? await supabase.from('retweets').insert([{ tweet_id: tweetId, user_id: profile.id }])
      : await supabase
          .from('retweets')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', profile.id)

    if (error) toggleRetweetState(tweetId, profile.id, isRetweeted)
  }

  const handleToggleBookmark = async (tweetId: string, isBookmarked: boolean) => {
    if (!profile) return
    const next = !isBookmarked
    toggleBookmarkState(tweetId, profile.id, next)

    const { error } = next
      ? await supabase.from('bookmarks').insert([{ tweet_id: tweetId, user_id: profile.id }])
      : await supabase
          .from('bookmarks')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', profile.id)

    if (error) toggleBookmarkState(tweetId, profile.id, isBookmarked)
  }

  const handleDeleteTweet = async (tweetId: string) => {
    if (!profile) return
    const { error } = await supabase.rpc('delete_own_tweet', { p_tweet_id: tweetId })
    if (error) {
      alert('No se pudo eliminar la publicación: ' + error.message)
      return
    }
    setMyTweets((current) => current.filter((tweet) => tweet.id !== tweetId))
  }

  if (loading) {
    return (
      <div>
        <header className="sticky top-14 z-10 flex items-center gap-4 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
          <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
          <div className="space-y-2">
            <div className="h-4 w-32 animate-pulse rounded bg-muted" />
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
          </div>
        </header>
        <div className="h-32 w-full animate-pulse bg-muted" />
        {[0, 1, 2].map((key) => (
          <TweetSkeleton key={key} />
        ))}
      </div>
    )
  }

  return (
    <div>
      <header className="sticky top-14 z-10 flex items-center gap-4 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
        <Link
          href="/"
          aria-label="Volver al inicio"
          className="rounded-full p-2 transition hover:bg-muted"
        >
          <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
          </svg>
        </Link>
        <div>
          <h1 className="text-xl font-bold">{profile?.display_name || profile?.username}</h1>
          <p className="text-xs text-muted-foreground">{myTweets.length} Publicaciones</p>
        </div>
      </header>

      <div className="border-b border-border pb-4">
        <div className="h-32 w-full overflow-hidden bg-muted">
          {profile?.header_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.header_url}
              alt="Portada del perfil"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-r from-accent/40 via-muted to-muted" />
          )}
        </div>
        <div className="-mt-12 mb-4 flex items-end justify-between px-4">
          <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-background bg-muted text-3xl font-bold">
            {profile?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt={profile.display_name || profile.username}
                className="h-full w-full object-cover"
              />
            ) : (
              profile?.username?.[0]?.toUpperCase()
            )}
          </div>
          <div className="flex items-center gap-2">
            {profile?.username && (
              <Link
                href={`/profile/${profile.username}`}
                className="rounded-full border border-border px-4 py-1.5 text-sm font-semibold transition hover:bg-muted"
              >
                Ver perfil público
              </Link>
            )}
            <button
              type="button"
              onClick={isEditing ? cancelEditing : startEditing}
              className="rounded-full border border-border px-4 py-1.5 text-sm font-bold transition hover:bg-muted"
            >
              {isEditing ? 'Cancelar' : 'Editar perfil'}
            </button>
          </div>
        </div>

        {isEditing ? (
          <form onSubmit={handleUpdateProfile} className="space-y-3 px-4">
            <div>
              <label className="text-xs text-muted-foreground">Nombre público</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={50}
                required
                className="w-full rounded-lg border border-border bg-muted p-2 text-foreground focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Biografía</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={160}
                rows={3}
                className="w-full resize-none rounded-lg border border-border bg-muted p-2 text-foreground focus:border-accent focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs text-muted-foreground">Foto de perfil</label>
                <div className="mt-1 flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatarUrl} alt="Avatar" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        {(profile?.username?.[0] ?? 'U').toUpperCase()}
                      </span>
                    )}
                  </div>
                  <label className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-sm font-semibold transition hover:bg-muted">
                    {uploadingAvatar ? 'Subiendo...' : 'Subir foto'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingAvatar}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) uploadImage(file, 'avatars', setUploadingAvatar)
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Foto de portada</label>
                <div className="mt-1 flex items-center gap-3">
                  <div className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                    {headerUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={headerUrl} alt="Portada" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-xs text-muted-foreground">Sin foto</span>
                    )}
                  </div>
                  <label className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-sm font-semibold transition hover:bg-muted">
                    {uploadingHeader ? 'Subiendo...' : 'Subir portada'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingHeader}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) uploadImage(file, 'headers', setUploadingHeader)
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Ubicación</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={100}
                  placeholder="Ciudad, país"
                  className="w-full rounded-lg border border-border bg-muted p-2 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Sitio web</label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  maxLength={255}
                  placeholder="tusitio.com"
                  className="w-full rounded-lg border border-border bg-muted p-2 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Fecha de nacimiento</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full rounded-lg border border-border bg-muted p-2 text-foreground focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Usuario (no editable)</label>
                <input
                  type="text"
                  value={profile?.username ?? ''}
                  disabled
                  className="w-full cursor-not-allowed rounded-lg border border-border bg-background p-2 text-muted-foreground"
                />
              </div>
            </div>

            {errorMessage && <p className="text-sm text-red-400">{errorMessage}</p>}

            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-foreground px-4 py-1.5 text-sm font-bold text-background transition hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </form>
        ) : (
          <div className="px-4">
            <h2 className="text-xl font-bold">{profile?.display_name}</h2>
            <p className="text-sm text-muted-foreground">@{profile?.username}</p>

            {profile?.bio && <p className="mt-3 text-sm text-foreground">{profile.bio}</p>}

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {profile?.location && <span>📍 {profile.location}</span>}
              {profile?.website && (
                <a
                  href={formatWebsite(profile.website)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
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
                  📅 Se unió en {formatDate(profile.created_at, { month: 'long', year: 'numeric' })}
                </span>
              )}
            </div>

            <div className="mt-3 flex space-x-5 text-sm">
              <Link
                href={`/profile/${profile?.username ?? ''}/connections?type=following`}
                className="hover:underline"
              >
                <strong className="text-foreground">{following}</strong>{' '}
                <span className="text-muted-foreground">Siguiendo</span>
              </Link>
              <Link
                href={`/profile/${profile?.username ?? ''}/connections?type=followers`}
                className="hover:underline"
              >
                <strong className="text-foreground">{followers}</strong>{' '}
                <span className="text-muted-foreground">Seguidores</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      <div>
        <h3 className="border-b border-border p-4 text-sm font-bold text-muted-foreground">
          Tus publicaciones
        </h3>
        {myTweets.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">Aún no has publicado nada.</p>
        ) : (
          myTweets.map((tweet) => (
            <TweetCard
              key={`${tweet.reposted_by?.username ?? 'post'}-${tweet.id}`}
              tweet={tweet}
              currentUserId={profile?.id}
              onToggleLike={handleToggleLike}
              onToggleRetweet={handleToggleRetweet}
              onToggleBookmark={handleToggleBookmark}
              onDelete={handleDeleteTweet}
            />
          ))
        )}
      </div>
    </div>
  )
}
