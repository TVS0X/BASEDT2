'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import TweetCard, { type TweetData } from '@/components/TweetCard'
import TweetSkeleton from '@/components/TweetSkeleton'

interface BookmarkRow {
  tweet_id: string
  tweets: TweetData | TweetData[] | null
}

function getTweet(row: BookmarkRow): TweetData | null {
  if (Array.isArray(row.tweets)) return row.tweets[0] ?? null
  return row.tweets
}

export default function BookmarksPage() {
  const [tweets, setTweets] = useState<TweetData[]>([])
  const [userId, setUserId] = useState('')
  const [loading, setLoading] = useState(true)

  const router = useRouter()
  const supabase = createClient()

  const loadBookmarks = async (currentUserId: string) => {
    const { data, error } = await supabase
      .from('bookmarks')
      .select(
        `
        tweet_id,
        tweets (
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
          tweet_media (id, media_url, media_type, alt_text),
          replies(count),
          tweet_views(count)
        )
      `
      )
      .eq('user_id', currentUserId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error al obtener guardados:', error)
      setTweets([])
      return
    }

    const rows = (data ?? []) as unknown as BookmarkRow[]
    const found = rows.map(getTweet).filter((tweet): tweet is TweetData => Boolean(tweet))
    setTweets(found)
  }

  useEffect(() => {
    const init = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      setUserId(user.id)
      await loadBookmarks(user.id)
      setLoading(false)
    }

    init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  const handleToggleBookmark = async (tweetId: string, isBookmarked: boolean) => {
    if (!userId) return

    if (isBookmarked) {
      setTweets((current) => current.filter((tweet) => tweet.id !== tweetId))
      const { error } = await supabase
        .from('bookmarks')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', userId)

      if (error) loadBookmarks(userId)
    } else {
      const { error } = await supabase
        .from('bookmarks')
        .insert([{ tweet_id: tweetId, user_id: userId }])

      if (!error) loadBookmarks(userId)
    }
  }

  const handleToggleLike = async (tweetId: string, isLiked: boolean) => {
    if (!userId) return
    const next = !isLiked
    toggleLikeState(tweetId, userId, next)

    const { error } = next
      ? await supabase.from('likes').insert([{ tweet_id: tweetId, user_id: userId }])
      : await supabase
          .from('likes')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', userId)

    if (error) toggleLikeState(tweetId, userId, isLiked)
  }

  const handleToggleRetweet = async (tweetId: string, isRetweeted: boolean) => {
    if (!userId) return
    const next = !isRetweeted
    toggleRetweetState(tweetId, userId, next)

    const { error } = next
      ? await supabase.from('retweets').insert([{ tweet_id: tweetId, user_id: userId }])
      : await supabase
          .from('retweets')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', userId)

    if (error) toggleRetweetState(tweetId, userId, isRetweeted)
  }

  const handleDeleteTweet = async (tweetId: string) => {
    if (!userId) return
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
        <header className="sticky top-14 z-10 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
          <div className="h-5 w-32 animate-pulse rounded bg-muted" />
        </header>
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
          <h1 className="text-xl font-bold">Guardados</h1>
          <p className="text-xs text-muted-foreground">{tweets.length} tweets</p>
        </div>
      </header>

      <div>
        {tweets.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">
            Todavía no has guardado ningún tweet. Pulsa el ícono de marcador en cualquier
            publicación.
          </p>
        ) : (
          tweets.map((tweet) => (
            <TweetCard
              key={`${tweet.reposted_by?.username ?? 'post'}-${tweet.id}`}
              tweet={tweet}
              currentUserId={userId}
              isBookmarked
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
