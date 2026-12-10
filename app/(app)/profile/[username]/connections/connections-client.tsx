'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'

type Tab = 'followers' | 'following'

interface Person {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  bio: string | null
}

function PersonRow({ person }: { person: Person }) {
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

export default function ConnectionsClient({ username }: { username: string }) {
  const searchParams = useSearchParams()
  const initial = searchParams.get('type') === 'following' ? 'following' : 'followers'
  const [tab, setTab] = useState<Tab>(initial)
  const [people, setPeople] = useState<Person[]>([])
  const [profileName, setProfileName] = useState(username)
  const [loading, setLoading] = useState(true)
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

      const { data: profile } = await supabase
        .from('profiles')
        .select('id, username, display_name')
        .ilike('username', username)
        .maybeSingle()

      if (!active) return

      if (!profile) {
        setNotFound(true)
        setLoading(false)
        return
      }

      setProfileName(profile.display_name || profile.username)

      const query =
        tab === 'followers'
          ? supabase
              .from('follows')
              .select('profiles:follower_id (id, username, display_name, avatar_url, bio)')
              .eq('following_id', profile.id)
          : supabase
              .from('follows')
              .select('profiles:following_id (id, username, display_name, avatar_url, bio)')
              .eq('follower_id', profile.id)

      const { data } = await query
      if (!active) return

      const rows = (data ?? []) as unknown as { profiles: Person | Person[] | null }[]
      const list = rows
        .map((row) => (Array.isArray(row.profiles) ? row.profiles[0] ?? null : row.profiles))
        .filter((person): person is Person => Boolean(person))

      setPeople(list)
      setLoading(false)
    }

    load()

    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, tab])

  if (notFound) {
    return (
      <div className="p-8 text-center">
        <h1 className="text-xl font-bold">Esta cuenta no existe</h1>
        <Link href="/" className="mt-4 inline-block text-accent hover:underline">
          Volver al inicio
        </Link>
      </div>
    )
  }

  return (
    <div>
      <header className="sticky top-14 z-10 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
        <div className="flex items-center gap-4">
          <Link
            href={`/profile/${username}`}
            aria-label="Volver al perfil"
            className="rounded-full p-2 transition hover:bg-muted"
          >
            <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
            </svg>
          </Link>
          <div>
            <h1 className="text-xl font-bold">{profileName}</h1>
            <p className="text-xs text-muted-foreground">@{username}</p>
          </div>
        </div>
      </header>

      <div className="flex border-b border-border">
        <button
          type="button"
          onClick={() => {
            setTab('followers')
            setLoading(true)
            setPeople([])
          }}
          className={`flex-1 py-3 text-sm font-semibold transition hover:bg-muted ${
            tab === 'followers'
              ? 'border-b-2 border-accent text-foreground'
              : 'text-muted-foreground'
          }`}
        >
          Seguidores
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('following')
            setLoading(true)
            setPeople([])
          }}
          className={`flex-1 py-3 text-sm font-semibold transition hover:bg-muted ${
            tab === 'following'
              ? 'border-b-2 border-accent text-foreground'
              : 'text-muted-foreground'
          }`}
        >
          Siguiendo
        </button>
      </div>

      {loading ? (
        <div>
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="flex animate-pulse gap-3 border-b border-border p-4">
              <div className="h-11 w-11 shrink-0 rounded-full bg-muted" />
              <div className="flex-1 space-y-2 pt-1">
                <div className="h-3 w-1/3 rounded bg-muted" />
                <div className="h-3 w-1/4 rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : people.length === 0 ? (
        <p className="p-8 text-center text-muted-foreground">
          {tab === 'followers'
            ? 'Aún no hay seguidores.'
            : 'Aún no sigue a nadie.'}
        </p>
      ) : (
        people.map((person) => <PersonRow key={person.id} person={person} />)
      )}
    </div>
  )
}
