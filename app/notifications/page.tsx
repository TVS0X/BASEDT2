'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

interface NotificationActor {
  username: string
  display_name: string
  avatar_url: string | null
}

interface NotificationRow {
  id: string
  created_at: string
  is_read: boolean
  tweet_id: string | null
  notification_types: { code: string } | { code: string }[] | null
  actor: NotificationActor | NotificationActor[] | null
}

function getActor(row: NotificationRow): NotificationActor | null {
  if (Array.isArray(row.actor)) return row.actor[0] ?? null
  return row.actor
}

function getCode(row: NotificationRow) {
  if (Array.isArray(row.notification_types)) return row.notification_types[0]?.code ?? ''
  return row.notification_types?.code ?? ''
}

const labels: Record<string, string> = {
  like: 'le gustó tu publicación',
  retweet: 'reposteó tu publicación',
  reply: 'respondió a tu publicación',
  follow: 'empezó a seguirte',
  mention: 'te mencionó',
}

const icons: Record<string, string> = {
  like: '❤️',
  retweet: '🔄',
  reply: '💬',
  follow: '👤',
  mention: '💬',
}

const accent: Record<string, string> = {
  like: 'text-pink-500',
  retweet: 'text-green-500',
  reply: 'text-blue-400',
  follow: 'text-blue-400',
  mention: 'text-violet-400',
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationRow[]>([])
  const [loading, setLoading] = useState(true)

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const loadNotifications = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      const { data, error } = await supabase
        .from('notifications')
        .select(
          `
          id,
          created_at,
          is_read,
          tweet_id,
          notification_types (code),
          actor:profiles!actor_id (
            username,
            display_name,
            avatar_url
          )
        `
        )
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50)

      if (error) {
        console.error('Error al obtener notificaciones:', error)
      } else {
        setNotifications((data ?? []) as unknown as NotificationRow[])
      }

      setLoading(false)

      await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('recipient_id', user.id)
        .eq('is_read', false)
    }

    loadNotifications()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-zinc-400">Cargando notificaciones...</p>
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
              <h1 className="text-xl font-bold">Notificaciones</h1>
              <p className="text-xs text-zinc-500">{notifications.length} recientes</p>
            </div>
          </div>

          <Link
            href="/bookmarks"
            aria-label="Tweets guardados"
            className="p-2 rounded-full text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
          >
            <svg className="w-5 h-5 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2">
              <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z" />
            </svg>
          </Link>
        </header>

        <div>
          {notifications.length === 0 ? (
            <p className="p-8 text-center text-zinc-500">
              Aún no tienes notificaciones. Cuando alguien te siga, te dé like o repostee algo
              tuyo, aparecerá aquí.
            </p>
          ) : (
            notifications.map((notification) => {
              const actor = getActor(notification)
              const code = getCode(notification)
              const href = actor?.username ? `/profile/${actor.username}` : '/'

              return (
                <Link
                  key={notification.id}
                  href={href}
                  className={`flex items-start space-x-3 p-4 border-b border-zinc-800 transition hover:bg-zinc-950/60 ${
                    notification.is_read ? '' : 'bg-blue-500/5'
                  }`}
                >
                  <span className={`mt-0.5 text-lg ${accent[code] ?? 'text-zinc-400'}`}>
                    {icons[code] ?? '🔔'}
                  </span>

                  <div className="w-10 h-10 shrink-0 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-zinc-300 overflow-hidden">
                    {actor?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={actor.avatar_url}
                        alt={actor.display_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (actor?.username?.[0] ?? 'U').toUpperCase()
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-zinc-300">
                      <strong className="text-white">
                        {actor?.display_name || actor?.username || 'Alguien'}
                      </strong>{' '}
                      {labels[code] ?? 'interactuó contigo'}
                    </p>
                    <p className="text-xs text-zinc-500 mt-1">
                      {new Date(notification.created_at).toLocaleString('es', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>

                  {!notification.is_read && (
                    <span className="mt-2 w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                  )}
                </Link>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
