'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import type { User } from '@supabase/supabase-js'
import TweetCard, { type TweetData } from '@/components/TweetCard'

type FeedScope = 'all' | 'following'

export default function Home() {
  const [tweets, setTweets] = useState<TweetData[]>([])
  const [content, setContent] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [feed, setFeed] = useState<FeedScope>('all')
  const [loading, setLoading] = useState(true)

  const router = useRouter()
  const supabase = createClient()

  const fetchTweets = async (scope: FeedScope, currentUserId?: string) => {
    let query = supabase
      .from('tweets')
      .select(`
        id,
        content,
        created_at,
        user_id,
        profiles:user_id (
          username,
          display_name,
          avatar_url
        ),
        likes (
          user_id
        ),
        retweets (
          user_id
        )
      `)
      .order('created_at', { ascending: false })

    // En "Siguiendo" se muestran los tweets propios y los de las cuentas seguidas.
    if (scope === 'following' && currentUserId) {
      const { data: followingRows } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', currentUserId)

      const authorIds = [currentUserId, ...(followingRows ?? []).map((row) => row.following_id)]
      query = query.in('user_id', authorIds)
    }

    const { data, error } = await query

    if (error) {
      console.error('Error al obtener tweets:', error)
      setTweets([])
    } else if (data) {
      setTweets(data as unknown as TweetData[])
    }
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

  const handlePostTweet = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim() || !user) return

    const { error } = await supabase.from('tweets').insert([
      {
        user_id: user.id,
        content: content.trim(),
      },
    ])

    if (error) {
      alert('Error al publicar el tweet: ' + error.message)
    } else {
      setContent('')
      fetchTweets(feed, user.id)
    }
  }

  const handleToggleLike = async (tweetId: string, isLiked: boolean) => {
    if (!user) return

    if (isLiked) {
      await supabase
        .from('likes')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', user.id)
    } else {
      await supabase.from('likes').insert([{ tweet_id: tweetId, user_id: user.id }])
    }

    fetchTweets(feed, user.id)
  }

  const handleToggleRetweet = async (tweetId: string, isRetweeted: boolean) => {
    if (!user) return

    if (isRetweeted) {
      await supabase
        .from('retweets')
        .delete()
        .eq('tweet_id', tweetId)
        .eq('user_id', user.id)
    } else {
      await supabase.from('retweets').insert([{ tweet_id: tweetId, user_id: user.id }])
    }

    fetchTweets(feed, user.id)
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-zinc-400">Cargando Nidus...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white flex justify-center">
      <div className="w-full max-w-2xl border-x border-zinc-800 min-h-screen">
        {/* Encabezado con acceso al Perfil */}
        <header className="sticky top-0 z-10 bg-black/80 backdrop-blur-md border-b border-zinc-800 p-4 flex justify-between items-center">
          <h1 className="text-xl font-bold">Inicio</h1>
          <div className="flex items-center space-x-3">
            <Link
              href="/profile"
              className="text-xs border border-zinc-700 hover:bg-zinc-800 text-white font-semibold py-2 px-4 rounded-full transition"
            >
              Ver perfil
            </Link>
            <button
              onClick={handleSignOut}
              className="text-xs bg-zinc-800 hover:bg-zinc-700 text-white font-semibold py-2 px-4 rounded-full transition"
            >
              Cerrar sesión
            </button>
          </div>
        </header>

        {/* Pestañas del feed */}
        <div className="flex border-b border-zinc-800">
          <button
            type="button"
            onClick={() => setFeed('all')}
            className={`flex-1 py-3 text-sm font-semibold transition hover:bg-zinc-900 ${
              feed === 'all' ? 'text-white border-b-2 border-blue-500' : 'text-zinc-500'
            }`}
          >
            Para ti
          </button>
          <button
            type="button"
            onClick={() => setFeed('following')}
            className={`flex-1 py-3 text-sm font-semibold transition hover:bg-zinc-900 ${
              feed === 'following' ? 'text-white border-b-2 border-blue-500' : 'text-zinc-500'
            }`}
          >
            Siguiendo
          </button>
        </div>

        {/* Publicar tweet */}
        <div className="p-4 border-b border-zinc-800">
          <form onSubmit={handlePostTweet}>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="¿Qué está pasando?"
              maxLength={280}
              className="w-full bg-transparent text-white resize-none border-none focus:outline-none text-lg placeholder-zinc-500 min-h-[100px]"
            />
            <div className="flex justify-between items-center pt-2 border-t border-zinc-900">
              <span className="text-xs text-zinc-500">
                {280 - content.length} caracteres restantes
              </span>
              <button
                type="submit"
                disabled={!content.trim()}
                className="bg-blue-500 text-white font-bold px-5 py-2 rounded-full hover:bg-blue-600 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Publicar
              </button>
            </div>
          </form>
        </div>

        {/* Lista de tweets */}
        <div>
          {tweets.length === 0 ? (
            <p className="p-8 text-center text-zinc-500">
              {feed === 'following'
                ? 'Aún no sigues a nadie. Busca perfiles desde sus tweets o abre un perfil y pulsa Seguir.'
                : 'Aún no hay publicaciones.'}
            </p>
          ) : (
            tweets.map((tweet) => (
              <TweetCard
                key={tweet.id}
                tweet={tweet}
                currentUserId={user?.id}
                onToggleLike={handleToggleLike}
                onToggleRetweet={handleToggleRetweet}
              />
            ))
          )}
        </div>
      </div>
    </div>
  )
}
