'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import type { User } from '@supabase/supabase-js'

interface Tweet {
  id: string
  content: string
  created_at: string
  user_id: string
  profiles: {
    username: string
    display_name: string
    avatar_url: string | null
  }
  likes: { user_id: string }[]
  retweets: { user_id: string }[]
}

export default function Home() {
  const [tweets, setTweets] = useState<Tweet[]>([])
  const [content, setContent] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const router = useRouter()
  const supabase = createClient()

  const fetchTweets = async () => {
    const { data, error } = await supabase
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

    if (error) {
      console.error('Error al obtener tweets:', error)
    } else if (data) {
      setTweets(data as unknown as Tweet[])
    }
  }

  useEffect(() => {
    const checkUserAndFetchTweets = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }
      setUser(user)
      await fetchTweets()
      setLoading(false)
    }

    checkUserAndFetchTweets()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
      fetchTweets()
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
      await supabase
        .from('likes')
        .insert([{ tweet_id: tweetId, user_id: user.id }])
    }

    fetchTweets()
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
      await supabase
        .from('retweets')
        .insert([{ tweet_id: tweetId, user_id: user.id }])
    }

    fetchTweets()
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
            <p className="p-8 text-center text-zinc-500">Aún no hay publicaciones.</p>
          ) : (
            tweets.map((tweet) => {
              const isLiked = tweet.likes?.some((like) => like.user_id === user?.id)
              const isRetweeted = tweet.retweets?.some((rt) => rt.user_id === user?.id)

              return (
                <div key={tweet.id} className="p-4 border-b border-zinc-800 hover:bg-zinc-950/50 transition">
                  <div className="flex space-x-3">
                    <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-zinc-300">
                      {tweet.profiles?.username?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold">{tweet.profiles?.display_name || tweet.profiles?.username}</span>
                        <span className="text-zinc-500 text-sm">@{tweet.profiles?.username}</span>
                        <span className="text-zinc-600 text-sm">·</span>
                        <span className="text-zinc-500 text-sm">
                          {new Date(tweet.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      
                      <p className="mt-1 text-zinc-200 whitespace-pre-line">{tweet.content}</p>

                      {/* Botones de acción: Retweet y Like */}
                      <div className="flex space-x-8 mt-3 text-zinc-500 text-sm">
                        {/* Botón Retweet */}
                        <button
                          onClick={() => handleToggleRetweet(tweet.id, isRetweeted)}
                          className={`flex items-center space-x-2 transition ${
                            isRetweeted ? 'text-green-500 font-bold' : 'hover:text-green-500'
                          }`}
                        >
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path d="M4.5 3.88l4.4 4.4-1.41 1.41L4.5 6.71V17h11v2H3.5V5.88l-1.09 1.09L1 5.56l3.5-3.68zM19.5 20.12l-4.4-4.4 1.41-1.41 2.99 2.99V7h-11V5h13v11.12l1.09-1.09 1.41 1.41-3.5 3.68z"/>
                          </svg>
                          <span>{tweet.retweets?.length || 0}</span>
                        </button>

                        {/* Botón Like */}
                        <button
                          onClick={() => handleToggleLike(tweet.id, isLiked)}
                          className={`flex items-center space-x-2 transition ${
                            isLiked ? 'text-pink-600 font-bold' : 'hover:text-pink-600'
                          }`}
                        >
                          <svg
                            className={`w-4 h-4 ${isLiked ? 'fill-current text-pink-600' : 'fill-none stroke-current'}`}
                            viewBox="0 0 24 24"
                            strokeWidth="2"
                          >
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                          </svg>
                          <span>{tweet.likes?.length || 0}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}