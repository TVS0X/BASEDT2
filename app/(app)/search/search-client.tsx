'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import TweetCard, { type TweetData } from '@/components/TweetCard'
import TweetSkeleton from '@/components/TweetSkeleton'

type SearchTab = 'tweets' | 'people'

interface Person {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  bio: string | null
}

interface Trend {
  tag: string
  count: number
}

const hashtagPattern = /#[\p{L}\p{N}_]+/gu

function buildTrends(contents: string[]): Trend[] {
  const found = new Map<string, Trend>()

  for (const content of contents) {
    for (const match of content.match(hashtagPattern) ?? []) {
      const key = match.toLowerCase()
      const current = found.get(key)
      if (current) {
        current.count += 1
      } else {
        found.set(key, { tag: match, count: 1 })
      }
    }
  }

  return Array.from(found.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
}

function PersonCard({ person }: { person: Person }) {
  return (
    <Link
      href={`/profile/${person.username}`}
      className="flex items-start gap-3 border-b border-border p-4 transition hover:bg-muted/40"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-bold text-muted-foreground">
        {person.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={person.avatar_url}
            alt={person.display_name}
            className="h-full w-full object-cover"
          />
        ) : (
          (person.username[0] ?? 'U').toUpperCase()
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{person.display_name || person.username}</span>
        <span className="block truncate text-sm text-muted-foreground">@{person.username}</span>
        {person.bio && (
          <span className="mt-1 block line-clamp-2 text-sm text-muted-foreground">{person.bio}</span>
        )}
      </span>
    </Link>
  )
}

function SearchInner({ initialQuery }: { initialQuery: string }) {
  const [input, setInput] = useState(initialQuery)
  const [term, setTerm] = useState(initialQuery.trim())
  const [tab, setTab] = useState<SearchTab>('tweets')
  const [tweets, setTweets] = useState<TweetData[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [trends, setTrends] = useState<Trend[]>([])
  const [suggested, setSuggested] = useState<Person[]>([])
  const [userId, setUserId] = useState('')
  const [loading, setLoading] = useState(Boolean(initialQuery.trim()))
  const [loadingTrends, setLoadingTrends] = useState(true)

  const router = useRouter()
  const supabase = createClient()

  const peopleQuery = useMemo(() => term.replace(/^@/, '').replace(/[,()]/g, ''), [term])

  useEffect(() => {
    const loadAccount = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      setUserId(user.id)

      const [{ data: trendData }, { data: peopleData }] = await Promise.all([
        supabase
          .from('tweets')
          .select('content')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, bio')
          .neq('id', user.id)
          .order('created_at', { ascending: false })
          .limit(5),
      ])

      setTrends(buildTrends((trendData ?? []).map((row) => row.content as string)))
      setSuggested((peopleData ?? []) as Person[])
      setLoadingTrends(false)
    }

    loadAccount()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setTerm(input.trim()), 350)
    return () => clearTimeout(timer)
  }, [input])

  useEffect(() => {
    const run = async () => {
      if (!term) {
        setTweets([])
        setPeople([])
        setLoading(false)
        return
      }

      setLoading(true)

      if (tab === 'tweets') {
        const { data } = await supabase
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
            bookmarks (
          user_id
        ),
        tweet_media (id, media_url, media_type, alt_text),
          replies(count),
          tweet_views(count)
          `
          )
          .ilike('content', `%${term}%`)
          .order('created_at', { ascending: false })
          .limit(50)

        setTweets((data ?? []) as unknown as TweetData[])
      } else {
        const { data } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, bio')
          .or(`username.ilike.%${peopleQuery}%,display_name.ilike.%${peopleQuery}%`)
          .order('created_at', { ascending: false })
          .limit(30)

        setPeople((data ?? []) as Person[])
      }

      setLoading(false)
    }

    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, tab, peopleQuery])

  const patchTweet = (tweetId: string, patch: (tweet: TweetData) => TweetData) => {
    setTweets((current) => current.map((tweet) => (tweet.id === tweetId ? patch(tweet) : tweet)))
  }

  const toggleLikeState = (tweetId: string, id: string, active: boolean) => {
    patchTweet(tweetId, (tweet) => ({
      ...tweet,
      likes: active
        ? [...(tweet.likes ?? []), { user_id: id }]
        : (tweet.likes ?? []).filter((like) => like.user_id !== id),
    }))
  }

  const toggleRetweetState = (tweetId: string, id: string, active: boolean) => {
    patchTweet(tweetId, (tweet) => ({
      ...tweet,
      retweets: active
        ? [...(tweet.retweets ?? []), { user_id: id }]
        : (tweet.retweets ?? []).filter((retweet) => retweet.user_id !== id),
    }))
  }

  const toggleBookmarkState = (tweetId: string, id: string, active: boolean) => {
    patchTweet(tweetId, (tweet) => ({
      ...tweet,
      bookmarks: active
        ? [...(tweet.bookmarks ?? []), { user_id: id }]
        : (tweet.bookmarks ?? []).filter((bookmark) => bookmark.user_id !== id),
    }))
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

  const handleToggleBookmark = async (tweetId: string, isBookmarked: boolean) => {
    if (!userId) return
    const next = !isBookmarked
    toggleBookmarkState(tweetId, userId, next)

    const { error } = next
      ? await supabase.from('bookmarks').insert([{ tweet_id: tweetId, user_id: userId }])
      : await supabase
          .from('bookmarks')
          .delete()
          .eq('tweet_id', tweetId)
          .eq('user_id', userId)

    if (error) toggleBookmarkState(tweetId, userId, isBookmarked)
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

  const hasTerm = Boolean(term)

  return (
    <div>
      <header className="sticky top-14 z-10 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
        <h1 className="text-xl font-bold">Explorar</h1>
        <div className="mt-3 flex items-center gap-2 rounded-full border border-border bg-muted px-4 py-2">
          <svg
            className="h-4 w-4 shrink-0 text-muted-foreground"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            type="text"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Buscar personas, tweets o #temas"
            autoFocus
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {input && (
            <button
              type="button"
              onClick={() => setInput('')}
              aria-label="Limpiar búsqueda"
              className="rounded-full p-1 text-muted-foreground transition hover:bg-background hover:text-foreground"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </div>
      </header>

      {!hasTerm ? (
        <div>
          <h2 className="border-b border-border p-4 text-sm font-bold text-muted-foreground">
            Tendencias
          </h2>
          {loadingTrends ? (
            <div className="space-y-3 p-4">
              {[0, 1, 2, 3].map((key) => (
                <div key={key} className="h-10 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : trends.length === 0 ? (
            <p className="p-8 text-center text-muted-foreground">
              Aún no hay tendencias. Publica algo con un #tema para empezar.
            </p>
          ) : (
            trends.map((trend) => (
              <Link
                key={trend.tag}
                href={`/search?q=${encodeURIComponent(trend.tag)}`}
                className="block border-b border-border p-4 transition hover:bg-muted/40"
              >
                <span className="block text-sm font-bold">{trend.tag}</span>
                <span className="block text-xs text-muted-foreground">
                  {trend.count} {trend.count === 1 ? 'publicación' : 'publicaciones'}
                </span>
              </Link>
            ))
          )}

          {suggested.length > 0 && (
            <>
              <h2 className="border-b border-border p-4 text-sm font-bold text-muted-foreground">
                A quién seguir
              </h2>
              {suggested.map((person) => (
                <PersonCard key={person.id} person={person} />
              ))}
            </>
          )}
        </div>
      ) : (
        <>
          <div className="flex border-b border-border">
            <button
              type="button"
              onClick={() => setTab('tweets')}
              className={`flex-1 py-3 text-sm font-semibold transition hover:bg-muted ${
                tab === 'tweets'
                  ? 'border-b-2 border-accent text-foreground'
                  : 'text-muted-foreground'
              }`}
            >
              Publicaciones
            </button>
            <button
              type="button"
              onClick={() => setTab('people')}
              className={`flex-1 py-3 text-sm font-semibold transition hover:bg-muted ${
                tab === 'people'
                  ? 'border-b-2 border-accent text-foreground'
                  : 'text-muted-foreground'
              }`}
            >
              Personas
            </button>
          </div>

          {loading ? (
            tab === 'tweets' ? (
              [0, 1, 2, 3].map((key) => <TweetSkeleton key={key} />)
            ) : (
              [0, 1, 2, 3].map((key) => (
                <div key={key} className="flex animate-pulse gap-3 border-b border-border p-4">
                  <div className="h-11 w-11 shrink-0 rounded-full bg-muted" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3 w-1/3 rounded bg-muted" />
                    <div className="h-3 w-1/4 rounded bg-muted" />
                  </div>
                </div>
              ))
            )
          ) : tab === 'tweets' ? (
            tweets.length === 0 ? (
              <p className="p-8 text-center text-muted-foreground">
                No encontramos publicaciones con “{term}”.
              </p>
            ) : (
              tweets.map((tweet) => (
                <TweetCard
                  key={`${tweet.reposted_by?.username ?? 'post'}-${tweet.id}`}
                  tweet={tweet}
                  currentUserId={userId}
                  onToggleLike={handleToggleLike}
                  onToggleRetweet={handleToggleRetweet}
                  onToggleBookmark={handleToggleBookmark}
                  onDelete={handleDeleteTweet}
                />
              ))
            )
          ) : people.length === 0 ? (
            <p className="p-8 text-center text-muted-foreground">
              No encontramos personas con “{term}”.
            </p>
          ) : (
            people.map((person) => <PersonCard key={person.id} person={person} />)
          )}
        </>
      )}
    </div>
  )
}

export default function SearchClient() {
  const searchParams = useSearchParams()
  const query = searchParams.get('q') ?? ''

  return <SearchInner key={query} initialQuery={query} />
}
