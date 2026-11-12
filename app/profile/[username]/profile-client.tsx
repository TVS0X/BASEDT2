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

export default function PublicProfilePage({ username }: { username: string }) {
  const router = useRouter()
  const supabase = createClient()

  const [profile, setProfile] = useState<Profile | null>(null)
  const [tweets, setTweets] = useState<TweetData[]>([])
  const [currentUserId, setCurrentUserId] = useState('')
  const [followers, setFollowers] = useState(0)
  const [following, setFollowing] = useState(0)
  const [isFollowing, setIsFollowing] = useState(false)
  const [followBusy, setFollowBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  const loadTweets = async (profileId: string) => {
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
      .eq('user_id', profileId)
      .order('created_at', { ascending: false })

    if (tweetsData) {
      setTweets(tweetsData as unknown as TweetData[])
    }
  }

  useEffect(() => {
    const loadProfile = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      setCurrentUserId(user.id)

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .ilike('username', username)
        .maybeSingle()

      if (!profileData) {
        setNotFound(true)
        setLoading(false)
        return
      }

      const data = profileData as Profile
      setProfile(data)

      const [
        { count: followersCount },
        { count: followingCount },
        { data: followRow },
      ] = await Promise.all([
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', data.id),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', data.id),
        supabase
          .from('follows')
          .select('follower_id')
          .eq('follower_id', user.id)
          .eq('following_id', data.id)
          .maybeSingle(),
      ])

      setFollowers(followersCount ?? 0)
      setFollowing(followingCount ?? 0)
      setIsFollowing(Boolean(followRow))

      await loadTweets(data.id)
      setLoading(false)
    }

    loadProfile()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username])

  const handleToggleFollow = async () => {
    if (!profile || !currentUserId || followBusy) return

    setFollowBusy(true)

    if (isFollowing) {
      const { error } = await supabase
        .from('follows')
        .delete()
        .eq('follower_id', currentUserId)
        .eq('following_id', profile.id)

      if (!error) {
        setIsFollowing(false)
        setFollowers((count) => Math.max(0, count - 1))
      }
    } else {
      const { error } = await supabase
        .from('follows')
        .insert([{ follower_id: currentUserId, following_id: profile.id }])

      if (error) {
        alert('No se pudo seguir a este usuario: ' + error.message)
      } else {
        setIsFollowing(true)
        setFollowers((count) => count + 1)
      }
    }

    setFollowBusy(false)
  }

  const handleToggleLike = async (tweetId: string, isLiked: boolean) => {
    if (!currentUserId) return

    if (isLiked) {
      await supabase
        .from('likes')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', currentUserId)
    } else {
      await supabase.from('likes').insert([{ tweet_id: tweetId, user_id: currentUserId }])
    }

    if (profile) loadTweets(profile.id)
  }

  const handleToggleRetweet = async (tweetId: string, isRetweeted: boolean) => {
    if (!currentUserId) return

    if (isRetweeted) {
      await supabase
        .from('retweets')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', currentUserId)
    } else {
      await supabase.from('retweets').insert([{ tweet_id: tweetId, user_id: currentUserId }])
    }

    if (profile) loadTweets(profile.id)
  }

  const handleToggleBookmark = async (tweetId: string, isBookmarked: boolean) => {
    if (!currentUserId) return

    if (isBookmarked) {
      await supabase
        .from('bookmarks')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', currentUserId)
    } else {
      await supabase.from('bookmarks').insert([{ tweet_id: tweetId, user_id: currentUserId }])
    }

    if (profile) loadTweets(profile.id)
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-zinc-400">Cargando perfil...</p>
      </div>
    )
  }

  if (notFound || !profile) {
    return (
      <div className="min-h-screen bg-black text-white flex justify-center">
        <div className="w-full max-w-2xl border-x border-zinc-800 min-h-screen p-8 text-center">
          <h1 className="text-xl font-bold">Esta cuenta no existe</h1>
          <p className="mt-2 text-zinc-500">
            No encontramos a nadie con el usuario @{username}.
          </p>
          <Link
            href="/"
            className="inline-block mt-6 bg-blue-500 hover:bg-blue-600 transition text-white font-bold px-5 py-2 rounded-full"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    )
  }

  const isOwnProfile = currentUserId === profile.id

  return (
    <div className="min-h-screen bg-black text-white flex justify-center">
      <div className="w-full max-w-2xl border-x border-zinc-800 min-h-screen">
        <header className="sticky top-0 z-10 bg-black/80 backdrop-blur-md border-b border-zinc-800 p-4 flex items-center space-x-4">
          <Link href="/" className="p-2 hover:bg-zinc-800 rounded-full transition">
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
            </svg>
          </Link>
          <div>
            <h1 className="text-xl font-bold">{profile.display_name}</h1>
            <p className="text-xs text-zinc-500">{tweets.length} Publicaciones</p>
          </div>
        </header>

        <div className="border-b border-zinc-800 pb-4">
          <div className="h-32 w-full bg-zinc-800 overflow-hidden">
            {profile.header_url ? (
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

          <div className="px-4 flex justify-end items-end -mt-12 mb-4">
            <div className="w-24 h-24 rounded-full bg-zinc-900 border-4 border-black flex items-center justify-center text-3xl font-bold overflow-hidden">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt={profile.display_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                profile.username[0]?.toUpperCase()
              )}
            </div>
          </div>

          <div className="px-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">{profile.display_name}</h2>
                <p className="text-zinc-500 text-sm">@{profile.username}</p>
              </div>

              {isOwnProfile ? (
                <Link
                  href="/profile"
                  className="border border-zinc-600 hover:bg-zinc-800 font-bold px-4 py-1.5 rounded-full text-sm transition"
                >
                  Editar perfil
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  disabled={followBusy}
                  className={`font-bold px-4 py-1.5 rounded-full text-sm transition disabled:opacity-50 ${
                    isFollowing
                      ? 'border border-zinc-600 hover:border-red-500 hover:text-red-400 hover:bg-red-500/10'
                      : 'bg-white text-black hover:bg-zinc-200'
                  }`}
                >
                  {followBusy ? '...' : isFollowing ? 'Siguiendo' : 'Seguir'}
                </button>
              )}
            </div>

            {profile.bio && <p className="mt-3 text-zinc-200 text-sm">{profile.bio}</p>}

            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-sm text-zinc-500">
              {profile.location && <span>📍 {profile.location}</span>}
              {profile.website && (
                <a
                  href={formatWebsite(profile.website)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-400 hover:underline"
                >
                  🔗 {profile.website.replace(/^https?:\/\//i, '')}
                </a>
              )}
              {profile.birth_date && (
                <span>
                  🎂{' '}
                  {formatDate(`${profile.birth_date}T00:00:00`, {
                    day: 'numeric',
                    month: 'long',
                  })}
                </span>
              )}
              <span>
                📅 Se unió en{' '}
                {formatDate(profile.created_at, { month: 'long', year: 'numeric' })}
              </span>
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
        </div>

        <div>
          <h3 className="p-4 font-bold border-b border-zinc-800 text-zinc-400 text-sm">
            Publicaciones
          </h3>
          {tweets.length === 0 ? (
            <p className="p-8 text-center text-zinc-500">Este usuario aún no ha publicado nada.</p>
          ) : (
            tweets.map((tweet) => (
              <TweetCard
                key={tweet.id}
                tweet={tweet}
                currentUserId={currentUserId}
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
