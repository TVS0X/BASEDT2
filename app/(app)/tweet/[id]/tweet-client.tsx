'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import TweetCard, { TweetData } from '@/components/TweetCard'

interface Reply {
  id: string
  content: string
  created_at: string
  user_id: string
  profiles?: { username: string; display_name: string; avatar_url: string | null } | { username: string; display_name: string; avatar_url: string | null }[] | null
}

function getReplyAuthor(reply: Reply) {
  if (Array.isArray(reply.profiles)) return reply.profiles[0] ?? null
  return reply.profiles ?? null
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('es', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function TweetClient({ tweetId }: { tweetId: string }) {
  const [tweet, setTweet] = useState<TweetData | null>(null)
  const [replies, setReplies] = useState<Reply[]>([])
  const [currentUserId, setCurrentUserId] = useState('')
  const [loading, setLoading] = useState(true)
  const [replyText, setReplyText] = useState('')
  const [posting, setPosting] = useState(false)
  const [notFound, setNotFound] = useState(false)

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    let active = true

    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      if (!active) return
      setCurrentUserId(user.id)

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

      const [{ data: tweetData }, { data: replyData }] = await Promise.all([
        supabase.from('tweets').select(tweetSelect).eq('id', tweetId).maybeSingle(),
        supabase
          .from('replies')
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
          )
        `
          )
          .eq('tweet_id', tweetId)
          .order('created_at', { ascending: true }),
      ])

      if (!active) return

      if (!tweetData) {
        setNotFound(true)
        setLoading(false)
        return
      }

      setTweet(tweetData as unknown as TweetData)
      setReplies((replyData ?? []) as unknown as Reply[])
      setLoading(false)
    }

    void load()

    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tweetId])

  const patchTweet = (id: string, patch: (t: TweetData) => TweetData) => {
    setTweet((current) => (current && current.id === id ? patch(current) : current))
  }

  const handleToggleLike = async (id: string, isLiked: boolean) => {
    if (!currentUserId) return
    patchTweet(id, (t) => ({
      ...t,
      likes: isLiked
        ? (t.likes ?? []).filter((l) => l.user_id !== currentUserId)
        : [...(t.likes ?? []), { user_id: currentUserId }],
    }))
    const { error } = isLiked
      ? await supabase.from('likes').delete().eq('user_id', currentUserId).eq('tweet_id', id)
      : await supabase.from('likes').insert([{ user_id: currentUserId, tweet_id: id }])
    if (error) {
      patchTweet(id, (t) => ({
        ...t,
        likes: !isLiked
          ? (t.likes ?? []).filter((l) => l.user_id !== currentUserId)
          : [...(t.likes ?? []), { user_id: currentUserId }],
      }))
    }
  }

  const handleToggleRetweet = async (id: string, isRetweeted: boolean) => {
    if (!currentUserId) return
    patchTweet(id, (t) => ({
      ...t,
      retweets: isRetweeted
        ? (t.retweets ?? []).filter((r) => r.user_id !== currentUserId)
        : [...(t.retweets ?? []), { user_id: currentUserId }],
    }))
    const { error } = isRetweeted
      ? await supabase.from('retweets').delete().eq('user_id', currentUserId).eq('tweet_id', id)
      : await supabase.from('retweets').insert([{ user_id: currentUserId, tweet_id: id }])
    if (error) {
      patchTweet(id, (t) => ({
        ...t,
        retweets: !isRetweeted
          ? (t.retweets ?? []).filter((r) => r.user_id !== currentUserId)
          : [...(t.retweets ?? []), { user_id: currentUserId }],
      }))
    }
  }

  const handleToggleBookmark = async (id: string, isBookmarked: boolean) => {
    if (!currentUserId) return
    patchTweet(id, (t) => ({
      ...t,
      bookmarks: isBookmarked
        ? (t.bookmarks ?? []).filter((b) => b.user_id !== currentUserId)
        : [...(t.bookmarks ?? []), { user_id: currentUserId }],
    }))
    const { error } = isBookmarked
      ? await supabase.from('bookmarks').delete().eq('user_id', currentUserId).eq('tweet_id', id)
      : await supabase.from('bookmarks').insert([{ user_id: currentUserId, tweet_id: id }])
    if (error) {
      patchTweet(id, (t) => ({
        ...t,
        bookmarks: !isBookmarked
          ? (t.bookmarks ?? []).filter((b) => b.user_id !== currentUserId)
          : [...(t.bookmarks ?? []), { user_id: currentUserId }],
      }))
    }
  }

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!replyText.trim() || !currentUserId || posting) return

    setPosting(true)
    const content = replyText.trim()
    const { data, error } = await supabase
      .from('replies')
      .insert([{ tweet_id: tweetId, user_id: currentUserId, content }])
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
        )
      `
      )
      .single()

    setPosting(false)

    if (error || !data) {
      alert('No se pudo publicar la respuesta: ' + (error?.message ?? 'intenta de nuevo'))
      return
    }

    setReplies((current) => [...current, data as unknown as Reply])
    setReplyText('')
    setTweet((current) => {
      if (!current) return current
      const prev = Array.isArray(current.replies) ? current.replies[0]?.count ?? 0 : current.replies?.count ?? 0
      return { ...current, replies: [{ count: prev + 1 }] }
    })
  }

  const handleDeleteTweet = async (id: string) => {
    if (!currentUserId) return
    const { error } = await supabase.rpc('delete_own_tweet', { p_tweet_id: id })
    if (error) {
      alert('No se pudo eliminar la publicación: ' + error.message)
      return
    }
    router.push('/')
  }

  if (loading) {
    return (
      <div>
        <header className="sticky top-14 z-10 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
          <h1 className="text-xl font-bold">Publicación</h1>
        </header>
        <div className="p-4 text-muted-foreground">Cargando...</div>
      </div>
    )
  }

  if (notFound || !tweet) {
    return (
      <div className="p-8 text-center">
        <h1 className="text-xl font-bold">Esta publicación no existe</h1>
        <Link href="/" className="mt-4 inline-block text-accent hover:underline">
          Volver al inicio
        </Link>
      </div>
    )
  }

  return (
    <div>
      <header className="sticky top-14 z-10 flex items-center gap-4 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Volver"
          className="rounded-full p-2 transition hover:bg-muted"
        >
          <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
          </svg>
        </button>
        <h1 className="text-xl font-bold">Publicación</h1>
      </header>

      <TweetCard
        tweet={tweet}
        currentUserId={currentUserId}
        onToggleLike={handleToggleLike}
        onToggleRetweet={handleToggleRetweet}
        onToggleBookmark={handleToggleBookmark}
        onDelete={handleDeleteTweet}
      />

      <div className="border-b border-border p-4">
        <form onSubmit={handleReply} className="flex gap-3">
          <textarea
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Publica tu respuesta"
            maxLength={280}
            className="min-h-[72px] flex-1 resize-none rounded-xl border border-border bg-transparent p-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          <div className="flex flex-col items-end justify-between">
            <span className="text-xs text-muted-foreground">{280 - replyText.length}</span>
            <button
              type="submit"
              disabled={!replyText.trim() || posting}
              className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {posting ? '...' : 'Responder'}
            </button>
          </div>
        </form>
      </div>

      <div>
        {replies.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">Aún no hay respuestas.</p>
        ) : (
          replies.map((reply) => {
            const author = getReplyAuthor(reply)
            const username = author?.username ?? 'usuario'
            const displayName = author?.display_name ?? 'Usuario'
            return (
              <article key={reply.id} className="border-b border-border p-4">
                <div className="flex gap-3">
                  <Link
                    href={`/profile/${username}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-bold text-muted-foreground"
                  >
                    {author?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={author.avatar_url} alt={displayName} className="h-full w-full object-cover" />
                    ) : (
                      (username[0] ?? 'U').toUpperCase()
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-sm">
                      <Link href={`/profile/${username}`} className="font-bold hover:underline">
                        {displayName}
                      </Link>
                      <span className="text-muted-foreground">@{username}</span>
                      <span className="text-muted-foreground">·</span>
                      <span className="text-muted-foreground">{formatDate(reply.created_at)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-line break-words text-foreground">{reply.content}</p>
                  </div>
                </div>
              </article>
            )
          })
        )}
      </div>
    </div>
  )
}
