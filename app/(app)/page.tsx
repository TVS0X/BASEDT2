'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import TweetCard, { type TweetData } from '@/components/TweetCard'
import TweetSkeleton from '@/components/TweetSkeleton'

type FeedScope = 'all' | 'following'

export default function Home() {
  const [tweets, setTweets] = useState<TweetData[]>([])
  const [content, setContent] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [feed, setFeed] = useState<FeedScope>('all')
  const [loading, setLoading] = useState(true)
  const [posting, setPosting] = useState(false)
  const [mediaFile, setMediaFile] = useState<File | null>(null)
  const [mediaPreview, setMediaPreview] = useState('')

  const router = useRouter()
  const supabase = createClient()

  const fetchTweets = async (scope: FeedScope, currentUserId?: string) => {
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

    let authorIds: string[] | null = null
    let blockedIds: string[] = []
    if (currentUserId) {
      const { data: blockedRows } = await supabase
        .from('blocks')
        .select('blocked_id')
        .eq('blocker_id', currentUserId)
      blockedIds = (blockedRows ?? []).map((row) => row.blocked_id as string)
    }
    if (scope === 'following' && currentUserId) {
      const { data: followingRows } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', currentUserId)
      authorIds = [currentUserId, ...(followingRows ?? []).map((row) => row.following_id)]
    }

    let tweetsQuery = supabase.from('tweets').select(tweetSelect).order('created_at', { ascending: false })
    if (authorIds) tweetsQuery = tweetsQuery.in('user_id', authorIds)

    let repostsQuery = supabase
      .from('retweets')
      .select(`created_at, user_id, profiles:user_id (username, display_name), tweets (${tweetSelect})`)
      .order('created_at', { ascending: false })
      .limit(50)
    if (authorIds) repostsQuery = repostsQuery.in('user_id', authorIds)

    const [{ data, error }, { data: repostData }] = await Promise.all([tweetsQuery, repostsQuery])

    if (error) {
      console.error('Error al obtener tweets:', error)
      setTweets([])
      return
    }

    const own = (data ?? []) as unknown as TweetData[]
    const reposts = ((repostData ?? []) as unknown as {
      created_at: string
      profiles: { username: string; display_name: string } | { username: string; display_name: string }[] | null
      tweets: TweetData | TweetData[] | null
    }[])
      .map((row) => {
        const tweet = Array.isArray(row.tweets) ? row.tweets[0] ?? null : row.tweets
        const reposter = Array.isArray(row.profiles) ? row.profiles[0] ?? null : row.profiles
        if (!tweet || !reposter) return null
        return {
          ...tweet,
          reposted_by: { username: reposter.username, display_name: reposter.display_name },
          reposted_at: row.created_at,
        } as TweetData
      })
      .filter((tweet): tweet is TweetData => Boolean(tweet))

    const merged = [...own, ...reposts].sort((a, b) => {
      const dateA = new Date(a.reposted_at ?? a.created_at).getTime()
      const dateB = new Date(b.reposted_at ?? b.created_at).getTime()
      return dateB - dateA
    })

    const seen = new Set<string>()
    const deduped = merged.filter((tweet) => {
      const key = `${tweet.reposted_by ? 'rt' : 'tw'}:${tweet.id}:${tweet.reposted_by?.username ?? ''}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    const filtered = blockedIds.length
      ? deduped.filter((tweet) => !blockedIds.includes(tweet.user_id))
      : deduped

    setTweets(filtered)
  }

  useEffect(() => {
    const checkUserAndFetchTweets = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }
      setUser(user)
      await fetchTweets(feed, user.id)
      setLoading(false)
    }

    checkUserAndFetchTweets()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed])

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

  const handleMediaChange = async (file: File | null) => {
    if (!file) return

    if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file)
      const duration = await new Promise<number>((resolve) => {
        const video = document.createElement('video')
        video.preload = 'metadata'
        video.onloadedmetadata = () => {
          URL.revokeObjectURL(url)
          resolve(video.duration)
        }
        video.onerror = () => {
          URL.revokeObjectURL(url)
          resolve(0)
        }
        video.src = url
      })

      if (duration > 60) {
        alert('El video debe durar máximo 1 minuto.')
        return
      }
    }

    if (file.size > 20 * 1024 * 1024) {
      alert('El archivo debe pesar máximo 20 MB.')
      return
    }

    setMediaFile(file)
    setMediaPreview(URL.createObjectURL(file))
  }

  const clearMedia = () => {
    if (mediaPreview) URL.revokeObjectURL(mediaPreview)
    setMediaFile(null)
    setMediaPreview('')
  }

  const handlePostTweet = async (e: React.FormEvent) => {
    e.preventDefault()
    if ((!content.trim() && !mediaFile) || !user || posting) return

    setPosting(true)
    const text = content.trim()
    const { data, error } = await supabase
      .from('tweets')
      .insert([
        {
          user_id: user.id,
          content: text || ' ',
        },
      ])
      .select('id')
      .single()

    if (error || !data) {
      setPosting(false)
      alert('Error al publicar el tweet: ' + (error?.message ?? 'intenta de nuevo'))
      return
    }

    if (mediaFile) {
      const ext = mediaFile.name.split('.').pop()?.toLowerCase() || 'jpg'
      const path = `${user.id}/${data.id}/${Date.now()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('tweets').upload(path, mediaFile, {
        upsert: true,
        cacheControl: '3600',
      })

      if (!uploadError) {
        const { data: publicUrl } = supabase.storage.from('tweets').getPublicUrl(path)
        await supabase.from('tweet_media').insert([
          {
            tweet_id: data.id,
            media_url: publicUrl.publicUrl,
            media_type: mediaFile.type.startsWith('video/') ? 'video' : 'image',
            alt_text: null,
          },
        ])
      }
    }

    setPosting(false)
    setContent('')
    setMediaFile(null)
    setMediaPreview('')

    const names = Array.from(
      new Set((text.match(/(?<![\w@])@[A-Za-z0-9_]+/g) ?? []).map((match) => match.slice(1)))
    )

    if (names.length > 0) {
      const { data: found } = await supabase
        .from('profiles')
        .select('id, username')
        .or(names.map((name) => `username.ilike.${name}`).join(','))

      const rows = (found ?? [])
        .filter((profile) => profile.id !== user.id)
        .map((profile) => ({ tweet_id: data.id as string, mentioned_user_id: profile.id }))

      if (rows.length > 0) {
        await supabase.from('tweet_mentions').insert(rows)
      }
    }

    fetchTweets(feed, user.id)
  }

  const handleToggleLike = async (tweetId: string, isLiked: boolean) => {
    if (!user) return
    const next = !isLiked
    toggleLikeState(tweetId, user.id, next)

    const { error } = next
      ? await supabase.from('likes').insert([{ tweet_id: tweetId, user_id: user.id }])
      : await supabase
          .from('likes')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', user.id)

    if (error) toggleLikeState(tweetId, user.id, isLiked)
  }

  const handleToggleRetweet = async (tweetId: string, isRetweeted: boolean) => {
    if (!user) return
    const next = !isRetweeted
    toggleRetweetState(tweetId, user.id, next)

    const { error } = next
      ? await supabase.from('retweets').insert([{ tweet_id: tweetId, user_id: user.id }])
      : await supabase
          .from('retweets')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', user.id)

    if (error) toggleRetweetState(tweetId, user.id, isRetweeted)
  }

  const handleToggleBookmark = async (tweetId: string, isBookmarked: boolean) => {
    if (!user) return
    const next = !isBookmarked
    toggleBookmarkState(tweetId, user.id, next)

    const { error } = next
      ? await supabase.from('bookmarks').insert([{ tweet_id: tweetId, user_id: user.id }])
      : await supabase
          .from('bookmarks')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', user.id)

    if (error) toggleBookmarkState(tweetId, user.id, isBookmarked)
  }

  const handleDeleteTweet = async (tweetId: string) => {
    if (!user) return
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
          <h1 className="text-xl font-bold">Inicio</h1>
        </header>
        {[0, 1, 2, 3].map((key) => (
          <TweetSkeleton key={key} />
        ))}
      </div>
    )
  }

  return (
    <div>
      <header className="sticky top-14 z-10 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
        <h1 className="text-xl font-bold">Inicio</h1>
      </header>

      <div className="flex border-b border-border">
        <button
          type="button"
          onClick={() => setFeed('all')}
          className={`flex-1 py-3 text-sm font-semibold transition hover:bg-muted ${
            feed === 'all'
              ? 'border-b-2 border-accent text-foreground'
              : 'text-muted-foreground'
          }`}
        >
          Para ti
        </button>
        <button
          type="button"
          onClick={() => setFeed('following')}
          className={`flex-1 py-3 text-sm font-semibold transition hover:bg-muted ${
            feed === 'following'
              ? 'border-b-2 border-accent text-foreground'
              : 'text-muted-foreground'
          }`}
        >
          Siguiendo
        </button>
      </div>

      <div className="border-b border-border p-4">
        <form onSubmit={handlePostTweet}>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="¿Qué está pasando?"
            maxLength={280}
            className="min-h-[100px] w-full resize-none border-none bg-transparent text-lg text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          {mediaPreview && (
            <div className="relative mt-3 overflow-hidden rounded-2xl border border-border">
              {mediaFile?.type.startsWith('video/') ? (
                <video src={mediaPreview} controls className="max-h-80 w-full bg-black" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaPreview} alt="Vista previa" className="max-h-80 w-full object-cover" />
              )}
              <button
                type="button"
                onClick={clearMedia}
                aria-label="Quitar archivo"
                className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-1 text-xs font-semibold text-white transition hover:bg-black"
              >
                Quitar
              </button>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-border pt-3">
            <div className="flex items-center gap-3">
              <label className="cursor-pointer rounded-full p-2 text-accent transition hover:bg-accent/10">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="M21 15l-5-5L5 21" />
                </svg>
                <input
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null
                    handleMediaChange(file)
                    e.target.value = ''
                  }}
                />
              </label>
              <span className="text-xs text-muted-foreground">{280 - content.length}</span>
            </div>
            <button
              type="submit"
              disabled={(!content.trim() && !mediaFile) || posting}
              className="rounded-full bg-accent px-5 py-2 font-bold text-accent-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {posting ? 'Publicando...' : 'Publicar'}
            </button>
          </div>
        </form>
      </div>

      <div>
        {tweets.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">
            {feed === 'following'
              ? 'Aún no sigues a nadie. Busca perfiles desde sus tweets o abre un perfil y pulsa Seguir.'
              : 'Aún no hay publicaciones.'}
          </p>
        ) : (
          tweets.map((tweet) => (
            <TweetCard
              key={`${tweet.reposted_by?.username ?? 'post'}-${tweet.id}`}
              tweet={tweet}
              currentUserId={user?.id}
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
