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
  const [isBlocked, setIsBlocked] = useState(false)
  const [blockBusy, setBlockBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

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

      const [{ count: followersCount }, { count: followingCount }, { data: followRow }, { data: blockRow }] =
        await Promise.all([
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
          supabase
            .from('blocks')
            .select('blocker_id')
            .eq('blocker_id', user.id)
            .eq('blocked_id', data.id)
            .maybeSingle(),
        ])

      setFollowers(followersCount ?? 0)
      setFollowing(followingCount ?? 0)
      setIsFollowing(Boolean(followRow))
      setIsBlocked(Boolean(blockRow))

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
          .eq('user_id', data.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('retweets')
          .select(`created_at, tweets (${tweetSelect})`)
          .eq('user_id', data.id)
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
            reposted_by: { username: data.username, display_name: data.display_name },
            reposted_at: row.created_at,
          } as TweetData
        })
        .filter((tweet): tweet is TweetData => Boolean(tweet))

      const merged = [...own, ...reposts].sort((a, b) => {
        const dateA = new Date(a.reposted_at ?? a.created_at).getTime()
        const dateB = new Date(b.reposted_at ?? b.created_at).getTime()
        return dateB - dateA
      })

      setTweets(merged)
      setLoading(false)
    }

    loadProfile()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username])

  const handleToggleFollow = async () => {
    if (!profile || !currentUserId || followBusy || isBlocked) return

    const next = !isFollowing
    setFollowBusy(true)
    setIsFollowing(next)
    setFollowers((count) => Math.max(0, count + (next ? 1 : -1)))

    const { error } = next
      ? await supabase
          .from('follows')
          .insert([{ follower_id: currentUserId, following_id: profile.id }])
      : await supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUserId)
          .eq('following_id', profile.id)

    if (error) {
      setIsFollowing(!next)
      setFollowers((count) => Math.max(0, count + (next ? -1 : 1)))
    }

    setFollowBusy(false)
  }

  const handleToggleBlock = async () => {
    if (!profile || !currentUserId || blockBusy) return

    const next = !isBlocked
    const ok = window.confirm(
      next ? `¿Bloquear a @${profile.username}?` : `¿Desbloquear a @${profile.username}?`
    )
    if (!ok) return

    setBlockBusy(true)
    setIsBlocked(next)

    if (next) {
      const { error } = await supabase
        .from('blocks')
        .insert([{ blocker_id: currentUserId, blocked_id: profile.id }])

      if (error) {
        setIsBlocked(false)
        setBlockBusy(false)
        alert('No se pudo bloquear: ' + error.message)
        return
      }

      await Promise.all([
        supabase.from('follows').delete().eq('follower_id', currentUserId).eq('following_id', profile.id),
        supabase.from('follows').delete().eq('follower_id', profile.id).eq('following_id', currentUserId),
      ])

      if (isFollowing) {
        setIsFollowing(false)
        setFollowers((count) => Math.max(0, count - 1))
      }
    } else {
      const { error } = await supabase
        .from('blocks')
        .delete()
        .eq('blocker_id', currentUserId)
        .eq('blocked_id', profile.id)

      if (error) {
        setIsBlocked(true)
        setBlockBusy(false)
        alert('No se pudo desbloquear: ' + error.message)
        return
      }
    }

    setBlockBusy(false)
  }

  const patchTweet = (tweetId: string, patch: (tweet: TweetData) => TweetData) => {
    setTweets((current) => current.map((tweet) => (tweet.id === tweetId ? patch(tweet) : tweet)))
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
    if (!currentUserId) return
    const next = !isLiked
    toggleLikeState(tweetId, currentUserId, next)

    const { error } = next
      ? await supabase.from('likes').insert([{ tweet_id: tweetId, user_id: currentUserId }])
      : await supabase
          .from('likes')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', currentUserId)

    if (error) toggleLikeState(tweetId, currentUserId, isLiked)
  }

  const handleToggleRetweet = async (tweetId: string, isRetweeted: boolean) => {
    if (!currentUserId) return
    const next = !isRetweeted
    toggleRetweetState(tweetId, currentUserId, next)

    const { error } = next
      ? await supabase.from('retweets').insert([{ tweet_id: tweetId, user_id: currentUserId }])
      : await supabase
          .from('retweets')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', currentUserId)

    if (error) toggleRetweetState(tweetId, currentUserId, isRetweeted)
  }

  const handleToggleBookmark = async (tweetId: string, isBookmarked: boolean) => {
    if (!currentUserId) return
    const next = !isBookmarked
    toggleBookmarkState(tweetId, currentUserId, next)

    const { error } = next
      ? await supabase.from('bookmarks').insert([{ tweet_id: tweetId, user_id: currentUserId }])
      : await supabase
          .from('bookmarks')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', currentUserId)

    if (error) toggleBookmarkState(tweetId, currentUserId, isBookmarked)
  }

  const handleDeleteTweet = async (tweetId: string) => {
    if (!currentUserId) return
    const { error } = await supabase.rpc('delete_own_tweet', { p_tweet_id: tweetId })
    if (error) {
      alert('No se pudo eliminar la publicación: ' + error.message)
      return
    }
    setTweets((current) => current.filter((tweet) => tweet.id !== tweetId))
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

  if (notFound || !profile) {
    return (
      <div className="p-8 text-center">
        <h1 className="text-xl font-bold">Esta cuenta no existe</h1>
        <p className="mt-2 text-muted-foreground">
          No encontramos a nadie con el usuario @{username}.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full bg-accent px-5 py-2 font-bold text-accent-foreground transition hover:opacity-90"
        >
          Volver al inicio
        </Link>
      </div>
    )
  }

  const isOwnProfile = currentUserId === profile.id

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
          <h1 className="text-xl font-bold">{profile.display_name}</h1>
          <p className="text-xs text-muted-foreground">{tweets.length} Publicaciones</p>
        </div>
      </header>

      <div className="border-b border-border pb-4">
        <div className="h-32 w-full overflow-hidden bg-muted">
          {profile.header_url ? (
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

        <div className="-mt-12 mb-4 flex items-end justify-end px-4">
          <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-background bg-muted text-3xl font-bold">
            {profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt={profile.display_name}
                className="h-full w-full object-cover"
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
              <p className="text-sm text-muted-foreground">@{profile.username}</p>
            </div>

            {isOwnProfile ? (
              <Link
                href="/profile"
                className="rounded-full border border-border px-4 py-1.5 text-sm font-bold transition hover:bg-muted"
              >
                Editar perfil
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                {!isBlocked && (
                  <button
                    type="button"
                    onClick={handleToggleFollow}
                    disabled={followBusy}
                    className={`rounded-full px-4 py-1.5 text-sm font-bold transition disabled:opacity-50 ${
                      isFollowing
                        ? 'border border-border hover:border-red-500 hover:bg-red-500/10 hover:text-red-400'
                        : 'bg-foreground text-background hover:opacity-90'
                    }`}
                  >
                    {followBusy ? '...' : isFollowing ? 'Siguiendo' : 'Seguir'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleBlock}
                  disabled={blockBusy}
                  className={`rounded-full border px-4 py-1.5 text-sm font-bold transition disabled:opacity-50 ${
                    isBlocked
                      ? 'border-border text-foreground hover:bg-muted'
                      : 'border-red-500/40 text-red-500 hover:bg-red-500/10'
                  }`}
                >
                  {blockBusy ? '...' : isBlocked ? 'Bloqueado' : 'Bloquear'}
                </button>
              </div>
            )}
          </div>

          {profile.bio && <p className="mt-3 text-sm text-foreground">{profile.bio}</p>}

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {profile.location && <span>📍 {profile.location}</span>}
            {profile.website && (
              <a
                href={formatWebsite(profile.website)}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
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
              📅 Se unió en {formatDate(profile.created_at, { month: 'long', year: 'numeric' })}
            </span>
          </div>

          <div className="mt-3 flex space-x-5 text-sm">
            <Link
              href={`/profile/${profile.username}/connections?type=following`}
              className="hover:underline"
            >
              <strong className="text-foreground">{following}</strong>{' '}
              <span className="text-muted-foreground">Siguiendo</span>
            </Link>
            <Link
              href={`/profile/${profile.username}/connections?type=followers`}
              className="hover:underline"
            >
              <strong className="text-foreground">{followers}</strong>{' '}
              <span className="text-muted-foreground">Seguidores</span>
            </Link>
          </div>
        </div>
      </div>

      <div>
        <h3 className="border-b border-border p-4 text-sm font-bold text-muted-foreground">
          Publicaciones
        </h3>
        {isBlocked ? (
          <p className="p-8 text-center text-muted-foreground">
            Bloqueaste a @{profile.username}. Desbloquéalo para ver sus publicaciones.
          </p>
        ) : tweets.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">
            Este usuario aún no ha publicado nada.
          </p>
        ) : (
          tweets.map((tweet) => (
            <TweetCard
              key={`${tweet.reposted_by?.username ?? 'post'}-${tweet.id}`}
              tweet={tweet}
              currentUserId={currentUserId}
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
