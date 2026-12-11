'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

export interface TweetAuthor {
  username: string
  display_name: string
  avatar_url: string | null
}

export interface TweetMedia {
  id: string
  media_url: string
  media_type: string
  alt_text: string | null
}

export interface TweetData {
  id: string
  content: string
  created_at: string
  user_id: string
  profiles?: TweetAuthor | TweetAuthor[] | null
  likes?: { user_id: string }[] | null
  retweets?: { user_id: string }[] | null
  bookmarks?: { user_id: string }[] | null
  tweet_media?: TweetMedia[] | null
  replies?: { count: number }[] | { count: number } | null
  tweet_views?: { count: number }[] | { count: number } | null
  reposted_by?: {
    username: string
    display_name: string
  } | null
  reposted_at?: string | null
}

interface TweetCardProps {
  tweet: TweetData
  currentUserId?: string
  isBookmarked?: boolean
  onToggleLike?: (tweetId: string, isLiked: boolean) => void
  onToggleRetweet?: (tweetId: string, isRetweeted: boolean) => void
  onToggleBookmark?: (tweetId: string, isBookmarked: boolean) => void
  onDelete?: (tweetId: string) => void
}

function getAuthor(tweet: TweetData): TweetAuthor | null {
  if (Array.isArray(tweet.profiles)) return tweet.profiles[0] ?? null
  return tweet.profiles ?? null
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
  })
}

const tokenPattern = /(@[A-Za-z0-9_]+|#[\p{L}\p{N}_]+)/gu
const mentionPattern = /^@[A-Za-z0-9_]+$/
const hashtagPattern = /^#[\p{L}\p{N}_]+$/u

function TweetText({ content }: { content: string }) {
  const parts = content.split(tokenPattern)

  return (
    <p className="mt-1 whitespace-pre-line break-words text-foreground">
      {parts.map((part, index) => {
        if (mentionPattern.test(part)) {
          return (
            <Link
              key={index}
              href={`/profile/${part.slice(1)}`}
              className="text-accent hover:underline"
            >
              {part}
            </Link>
          )
        }

        if (hashtagPattern.test(part)) {
          return (
            <Link
              key={index}
              href={`/search?q=${encodeURIComponent(part)}`}
              className="text-accent hover:underline"
            >
              {part}
            </Link>
          )
        }

        return <span key={index}>{part}</span>
      })}
    </p>
  )
}

function getCount(value: TweetData['replies']): number {
  if (!value) return 0
  if (Array.isArray(value)) return value[0]?.count ?? 0
  return value.count ?? 0
}

export default function TweetCard({
  tweet,
  currentUserId,
  isBookmarked,
  onToggleLike,
  onToggleRetweet,
  onToggleBookmark,
  onDelete,
}: TweetCardProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const author = getAuthor(tweet)
  const username = author?.username ?? ''
  const initial = (username || 'U')[0].toUpperCase()

  const isLiked = tweet.likes?.some((like) => like.user_id === currentUserId) ?? false
  const isRetweeted =
    tweet.retweets?.some((retweet) => retweet.user_id === currentUserId) ?? false
  const bookmarked =
    isBookmarked ?? tweet.bookmarks?.some((bookmark) => bookmark.user_id === currentUserId) ?? false
  const replyCount = getCount(tweet.replies)
  const baseViews = getCount(tweet.tweet_views)
  const [extraViews, setExtraViews] = useState(0)
  const [viewedTweetId, setViewedTweetId] = useState('')
  const views = baseViews + (viewedTweetId === tweet.id ? extraViews : 0)

  useEffect(() => {
    if (!currentUserId) return
    const key = `viewed:v2:${tweet.id}`
    if (sessionStorage.getItem(key)) return

    const supabase = createClient()
    const registerView = async () => {
      const { error } = await supabase.from('tweet_views').insert([{ tweet_id: tweet.id }])
      if (error) return
      sessionStorage.setItem(key, '1')
      setViewedTweetId(tweet.id)
      setExtraViews(1)
    }

    void registerView()
  }, [tweet.id, currentUserId])

  return (
    <article className="p-4 border-b border-border hover:bg-muted/40 transition">
      {tweet.reposted_by && (
        <div className="mb-2 flex items-center gap-2 pl-8 text-xs font-semibold text-muted-foreground">
          <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
            <path d="M4.5 3.88l4.4 4.4-1.41 1.41L4.5 6.71V17h11v2H3.5V5.88l-1.09 1.09L1 5.56l3.5-3.68zM19.5 20.12l-4.4-4.4 1.41-1.41 2.99 2.99V7h-11V5h13v11.12l1.09-1.09 1.41 1.41-3.5 3.68z" />
          </svg>
          <span>{tweet.reposted_by.display_name || tweet.reposted_by.username} reposteó</span>
        </div>
      )}
      <div className="flex space-x-3">
        {username ? (
          <Link
            href={`/profile/${username}`}
            className="w-10 h-10 shrink-0 rounded-full bg-muted flex items-center justify-center font-bold text-muted-foreground overflow-hidden hover:opacity-80 transition"
            aria-label={`Ver perfil de ${username}`}
          >
            {author?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={author.avatar_url}
                alt={author.display_name || username}
                className="w-full h-full object-cover"
              />
            ) : (
              initial
            )}
          </Link>
        ) : (
          <div className="w-10 h-10 shrink-0 rounded-full bg-muted flex items-center justify-center font-bold text-muted-foreground">
            {initial}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center space-x-2 flex-wrap">
              {username ? (
                <Link href={`/profile/${username}`} className="font-bold hover:underline truncate">
                  {author?.display_name || username}
                </Link>
              ) : (
                <span className="font-bold">Usuario</span>
              )}
              {username && <span className="text-muted-foreground text-sm">@{username}</span>}
              <span className="text-muted-foreground text-sm">·</span>
              <Link href={`/tweet/${tweet.id}`} className="text-muted-foreground text-sm hover:underline">
                {formatDate(tweet.created_at)}
              </Link>
            </div>

            {currentUserId === tweet.user_id && onDelete && (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setMenuOpen((value) => !value)}
                  aria-label="Más opciones"
                  className="rounded-full p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
                    <circle cx="5" cy="12" r="2" />
                    <circle cx="12" cy="12" r="2" />
                    <circle cx="19" cy="12" r="2" />
                  </svg>
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-8 z-10 min-w-36 rounded-xl border border-border bg-surface py-1 shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false)
                        const ok = window.confirm('¿Eliminar esta publicación?')
                        if (ok) onDelete(tweet.id)
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-sm font-semibold text-red-500 transition hover:bg-muted"
                    >
                      Eliminar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <TweetText content={tweet.content} />

          {tweet.tweet_media && tweet.tweet_media.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-border">
              {tweet.tweet_media.map((media) =>
                media.media_type === 'video' ? (
                  <video
                    key={media.id}
                    src={media.media_url}
                    controls
                    className="max-h-96 w-full bg-black"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={media.id}
                    src={media.media_url}
                    alt={media.alt_text ?? 'Imagen del tweet'}
                    className="max-h-96 w-full object-cover"
                    loading="lazy"
                  />
                )
              )}
            </div>
          )}

          <div className="flex items-center gap-5 mt-3 text-muted-foreground text-sm">
            <Link
              href={`/tweet/${tweet.id}`}
              className="flex items-center space-x-2 hover:text-accent transition"
              aria-label="Responder"
            >
              <svg className="w-4 h-4 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              {replyCount > 0 && <span>{replyCount}</span>}
            </Link>

            <button
              type="button"
              onClick={onToggleRetweet ? () => onToggleRetweet(tweet.id, isRetweeted) : undefined}
              disabled={!onToggleRetweet}
              className={`flex items-center space-x-2 transition ${
                isRetweeted ? 'text-green-500 font-bold' : 'hover:text-green-500'
              } disabled:hover:text-muted-foreground disabled:cursor-default`}
              aria-label={isRetweeted ? 'Quitar retweet' : 'Retweetear'}
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M4.5 3.88l4.4 4.4-1.41 1.41L4.5 6.71V17h11v2H3.5V5.88l-1.09 1.09L1 5.56l3.5-3.68zM19.5 20.12l-4.4-4.4 1.41-1.41 2.99 2.99V7h-11V5h13v11.12l1.09-1.09 1.41 1.41-3.5 3.68z" />
              </svg>
              {tweet.retweets && tweet.retweets.length > 0 && <span>{tweet.retweets.length}</span>}
            </button>

            <button
              type="button"
              onClick={onToggleLike ? () => onToggleLike(tweet.id, isLiked) : undefined}
              disabled={!onToggleLike}
              className={`flex items-center space-x-2 transition ${
                isLiked ? 'text-pink-600 font-bold' : 'hover:text-pink-600'
              } disabled:hover:text-muted-foreground disabled:cursor-default`}
              aria-label={isLiked ? 'Quitar me gusta' : 'Dar me gusta'}
            >
              <svg
                className={`w-4 h-4 ${isLiked ? 'fill-current text-pink-600' : 'fill-none stroke-current'}`}
                viewBox="0 0 24 24"
                strokeWidth="2"
              >
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
              {tweet.likes && tweet.likes.length > 0 && <span>{tweet.likes.length}</span>}
            </button>

            <span className="flex items-center space-x-2" aria-label="Vistas">
              <svg className="w-4 h-4 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
                <circle cx="12" cy="12" r="2.5" />
              </svg>
              {views > 0 && <span>{views}</span>}
            </span>

            <button
              type="button"
              onClick={onToggleBookmark ? () => onToggleBookmark(tweet.id, bookmarked) : undefined}
              disabled={!onToggleBookmark}
              className={`flex items-center space-x-2 transition ${
                bookmarked ? 'text-blue-400' : 'hover:text-blue-400'
              } disabled:hover:text-muted-foreground disabled:cursor-default`}
              aria-label={bookmarked ? 'Quitar de guardados' : 'Guardar tweet'}
            >
              <svg
                className={`w-4 h-4 ${bookmarked ? 'fill-current' : 'fill-none stroke-current'}`}
                viewBox="0 0 24 24"
                strokeWidth="2"
              >
                <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
