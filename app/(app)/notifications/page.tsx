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
  reply: 'text-accent',
  follow: 'text-accent',
  mention: 'text-violet-400',
}

function NotificationSkeleton() {
  return (
    <div className="flex animate-pulse items-start gap-3 border-b border-border p-4">
      <div className="h-10 w-10 shrink-0 rounded-full bg-muted" />
      <div className="flex-1 space-y-2 pt-1">
        <div className="h-3 w-2/3 rounded bg-muted" />
        <div className="h-3 w-24 rounded bg-muted" />
      </div>
    </div>
  )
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
      <div>
        <header className="sticky top-14 z-10 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
          <div className="h-5 w-40 animate-pulse rounded bg-muted" />
        </header>
        {[0, 1, 2, 3].map((key) => (
          <NotificationSkeleton key={key} />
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
          <h1 className="text-xl font-bold">Notificaciones</h1>
          <p className="text-xs text-muted-foreground">{notifications.length} recientes</p>
        </div>
      </header>

      <div>
        {notifications.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">
            Aún no tienes notificaciones. Cuando alguien te siga, te dé like o repostee algo tuyo,
            aparecerá aquí.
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
                className={`flex items-start gap-3 border-b border-border p-4 transition hover:bg-muted/40 ${
                  notification.is_read ? '' : 'bg-accent/5'
                }`}
              >
                <span className={`mt-0.5 text-lg ${accent[code] ?? 'text-muted-foreground'}`}>
                  {icons[code] ?? '🔔'}
                </span>

                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-bold text-muted-foreground">
                  {actor?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={actor.avatar_url}
                      alt={actor.display_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (actor?.username?.[0] ?? 'U').toUpperCase()
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">
                    <strong>{actor?.display_name || actor?.username || 'Alguien'}</strong>{' '}
                    <span className="text-muted-foreground">
                      {labels[code] ?? 'interactuó contigo'}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Date(notification.created_at).toLocaleString('es', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>

                {!notification.is_read && (
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent" />
                )}
              </Link>
            )
          })
        )}
      </div>
    </div>
  )
}
