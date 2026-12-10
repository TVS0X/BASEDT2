'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import ThemeToggle from '@/components/ThemeToggle'

type NavIconName = 'home' | 'search' | 'bell' | 'bookmark' | 'user' | 'settings'

interface NavItem {
  href: string
  label: string
  icon: NavIconName
}

interface AccountProfile {
  username: string
  display_name: string
  avatar_url: string | null
}

const navItems: NavItem[] = [
  { href: '/', label: 'Inicio', icon: 'home' },
  { href: '/search', label: 'Explorar', icon: 'search' },
  { href: '/notifications', label: 'Notificaciones', icon: 'bell' },
  { href: '/bookmarks', label: 'Guardados', icon: 'bookmark' },
  { href: '/profile', label: 'Perfil', icon: 'user' },
  { href: '/settings', label: 'Configuración', icon: 'settings' },
]

function NavIcon({ name }: { name: NavIconName }) {
  if (name === 'home') {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 10.5L12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
        <path d="M9 21v-6h6v6" />
      </svg>
    )
  }

  if (name === 'search') {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
    )
  }

  if (name === 'bell') {
    return (
      <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
        <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z" />
      </svg>
    )
  }

  if (name === 'bookmark') {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z" />
      </svg>
    )
  }

  if (name === 'settings') {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 00.34 1.87l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.7 1.7 0 00-1.87-.34 1.7 1.7 0 00-1.04 1.55V21a2 2 0 01-4 0v-.09a1.7 1.7 0 00-1.11-1.55 1.7 1.7 0 00-1.87.34l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.7 1.7 0 004.6 15a1.7 1.7 0 00-1.55-1.04H3a2 2 0 010-4h.09A1.7 1.7 0 004.64 8.9a1.7 1.7 0 00-.34-1.87l-.06-.06a2 2 0 012.83-2.83l.06.06A1.7 1.7 0 008.9 4.6 1.7 1.7 0 0010 3.05V3a2 2 0 014 0v.09a1.7 1.7 0 001.06 1.55 1.7 1.7 0 001.87-.34l.06-.06a2 2 0 012.83 2.83l-.06.06A1.7 1.7 0 0019.4 9a1.7 1.7 0 001.55 1.04H21a2 2 0 010 4h-.09a1.7 1.7 0 00-1.51 1z" />
      </svg>
    )
  }

  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
    </svg>
  )
}

function NavLinks({
  pathname,
  unread,
  onNavigate,
}: {
  pathname: string
  unread: number
  onNavigate?: () => void
}) {
  return (
    <nav className="mt-6 space-y-1">
      {navItems.map((item) => {
        const active =
          pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href))

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              active
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <NavIcon name={item.icon} />
            <span className="flex-1">{item.label}</span>
            {item.icon === 'bell' && unread > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-foreground">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

function AccountFooter({
  profile,
  onSignOut,
  onNavigate,
}: {
  profile: AccountProfile | null
  onSignOut: () => void
  onNavigate?: () => void
}) {
  return (
    <div className="space-y-2">
      <ThemeToggle />
      {profile && (
        <Link
          href="/profile"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-muted"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-bold text-foreground">
            {profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt={profile.display_name}
                className="h-full w-full object-cover"
              />
            ) : (
              (profile.username[0] ?? 'U').toUpperCase()
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{profile.display_name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              @{profile.username}
            </span>
          </span>
        </Link>
      )}
      <button
        type="button"
        onClick={onSignOut}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
          <path d="M16 17l5-5-5-5M21 12H9" />
        </svg>
        Cerrar sesión
      </button>
    </div>
  )
}

export default function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [profile, setProfile] = useState<AccountProfile | null>(null)

  const pathname = usePathname()
  const router = useRouter()
  const [supabase] = useState(() => createClient())

  useEffect(() => {
    const loadAccount = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data } = await supabase
        .from('profiles')
        .select('username, display_name, avatar_url')
        .eq('id', user.id)
        .maybeSingle()

      if (data) setProfile(data as AccountProfile)

      if (pathname === '/notifications') {
        setUnread(0)
        return
      }

      const { count } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('recipient_id', user.id)
        .eq('is_read', false)

      setUnread(count ?? 0)
    }

    loadAccount()
  }, [pathname, supabase])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-border bg-background px-3 py-4 lg:flex">
        <div>
          <Link href="/" className="flex items-center gap-3 px-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-nidus.jpg" alt="Nidus" className="h-10 w-10 rounded-xl object-cover" />
            <span className="text-2xl font-black tracking-tight">Nidus</span>
          </Link>
          <NavLinks pathname={pathname} unread={unread} />
        </div>
        <AccountFooter profile={profile} onSignOut={handleSignOut} />
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background/85 px-4 backdrop-blur-md lg:hidden">
        <div className="flex flex-1 justify-start">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Abrir menú"
            className="rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>

        <Link href="/" className="flex items-center gap-2 text-lg font-black tracking-tight">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-nidus.jpg" alt="Nidus" className="h-8 w-8 rounded-lg object-cover" />
          <span>Nidus</span>
        </Link>

        <div className="flex flex-1 items-center justify-end gap-1">
          <Link
            href="/search"
            aria-label="Buscar"
            className="rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <NavIcon name="search" />
          </Link>

          <Link
            href="/notifications"
            aria-label="Notificaciones"
            className="relative rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <NavIcon name="bell" />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </Link>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar menú"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col justify-between border-r border-border bg-background p-4">
            <div>
              <div className="flex items-center justify-between px-1">
                <Link
                  href="/"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 text-xl font-black tracking-tight"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo-nidus.jpg" alt="Nidus" className="h-8 w-8 rounded-lg object-cover" />
                  <span>Nidus</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Cerrar"
                  className="rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              <NavLinks pathname={pathname} unread={unread} onNavigate={() => setOpen(false)} />
            </div>
            <AccountFooter
              profile={profile}
              onSignOut={handleSignOut}
              onNavigate={() => setOpen(false)}
            />
          </aside>
        </div>
      )}

      <main className="lg:pl-64">
        <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col border-x border-border bg-background">
          {children}
        </div>
      </main>
    </div>
  )
}
