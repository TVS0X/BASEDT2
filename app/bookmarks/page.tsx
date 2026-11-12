'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import TweetCard, { type TweetData } from '@/components/TweetCard'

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
          retweets (user_id)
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

  const handleToggleBookmark = async (tweetId: string, isBookmarked: boolean) => {
    if (!userId) return

    if (isBookmarked) {
      await supabase
        .from('bookmarks')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', userId)

      setTweets((current) => current.filter((tweet) => tweet.id !== tweetId))
    } else {
      await supabase.from('bookmarks').insert([{ tweet_id: tweetId, user_id: userId }])
      loadBookmarks(userId)
    }
  }

  const handleToggleLike = async (tweetId: string, isLiked: boolean) => {
    if (!userId) return

    if (isLiked) {
      await supabase
        .from('likes')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', userId)
    } else {
      await supabase.from('likes').insert([{ tweet_id: tweetId, user_id: userId }])
    }

    loadBookmarks(userId)
  }

  const handleToggleRetweet = async (tweetId: string, isRetweeted: boolean) => {
    if (!userId) return

    if (isRetweeted) {
      await supabase
        .from('retweets')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', userId)
    } else {
      await supabase.from('retweets').insert([{ tweet_id: tweetId, user_id: userId }])
    }

    loadBookmarks(userId)
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-zinc-400">Cargando guardados...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white flex justify-center">
      <div className="w-full max-w-2xl border-x border-zinc-800 min-h-screen">
        <header className="sticky top-0 z-10 bg-black/80 backdrop-blur-md border-b border-zinc-800 p-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link href="/" className="p-2 hover:bg-zinc-800 rounded-full transition">
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
              </svg>
            </Link>
            <div>
              <h1 className="text-xl font-bold">Guardados</h1>
              <p className="text-xs text-zinc-500">{tweets.length} tweets</p>
            </div>
          </div>

          <Link
            href="/notifications"
            aria-label="Notificaciones"
            className="p-2 rounded-full text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z" />
            </svg>
          </Link>
        </header>

        <div>
          {tweets.length === 0 ? (
            <p className="p-8 text-center text-zinc-500">
              Todavía no has guardado ningún tweet. Pulsa el ícono de marcador en cualquier
              publicación.
            </p>
          ) : (
            tweets.map((tweet) => (
              <TweetCard
                key={tweet.id}
                tweet={tweet}
                currentUserId={userId}
                isBookmarked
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
