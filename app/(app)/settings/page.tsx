'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useTheme, type Theme } from '@/components/ThemeProvider'

type SettingsTab = 'account' | 'privacy' | 'notifications' | 'appearance'

interface AccountData {
  username: string
  display_name: string
  email: string
}

interface PrivacyData {
  is_private: boolean
  allow_tagging: boolean
}

interface NotificationPrefs {
  push_likes: boolean
  push_retweets: boolean
  push_follows: boolean
  push_replies: boolean
  email_notifications: boolean
}

interface SettingsData {
  language: string
  autoplay_videos: boolean
}

const tabs: { id: SettingsTab; label: string }[] = [
  { id: 'account', label: 'Tu cuenta' },
  { id: 'privacy', label: 'Privacidad' },
  { id: 'notifications', label: 'Notificaciones' },
  { id: 'appearance', label: 'Pantalla' },
]

function Toggle({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string
  description?: string
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 border-b border-border px-4 py-4 transition hover:bg-muted/40">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        {description && (
          <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
        )}
      </span>
      <span className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="h-6 w-11 rounded-full bg-muted-foreground/30 transition peer-checked:bg-accent peer-disabled:opacity-50" />
        <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white transition peer-checked:translate-x-5 peer-disabled:opacity-50" />
      </span>
    </label>
  )
}

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="border-b border-border px-4 py-4">
      <h2 className="text-lg font-bold">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
  )
}

export default function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('account')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [userId, setUserId] = useState('')
  const [account, setAccount] = useState<AccountData>({
    username: '',
    display_name: '',
    email: '',
  })
  const [privacy, setPrivacy] = useState<PrivacyData>({
    is_private: false,
    allow_tagging: true,
  })
  const [notifications, setNotifications] = useState<NotificationPrefs>({
    push_likes: true,
    push_retweets: true,
    push_follows: true,
    push_replies: true,
    email_notifications: true,
  })
  const [settings, setSettings] = useState<SettingsData>({
    language: 'es',
    autoplay_videos: true,
  })

  const router = useRouter()
  const supabase = createClient()
  const { theme, setTheme } = useTheme()

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      setUserId(user.id)

      const [profileRes, settingsRes, privacyRes, notifRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('username, display_name')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('user_settings')
          .select('language, autoplay_videos')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('user_privacy')
          .select('is_private, allow_tagging')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('user_notification_preferences')
          .select('push_likes, push_retweets, push_follows, push_replies, email_notifications')
          .eq('user_id', user.id)
          .maybeSingle(),
      ])

      setAccount({
        username: profileRes.data?.username ?? '',
        display_name: profileRes.data?.display_name ?? '',
        email: user.email ?? '',
      })

      if (settingsRes.data) {
        setSettings({
          language: settingsRes.data.language ?? 'es',
          autoplay_videos: settingsRes.data.autoplay_videos ?? true,
        })
      }

      if (privacyRes.data) {
        setPrivacy({
          is_private: privacyRes.data.is_private ?? false,
          allow_tagging: privacyRes.data.allow_tagging ?? true,
        })
      }

      if (notifRes.data) {
        setNotifications({
          push_likes: notifRes.data.push_likes ?? true,
          push_retweets: notifRes.data.push_retweets ?? true,
          push_follows: notifRes.data.push_follows ?? true,
          push_replies: notifRes.data.push_replies ?? true,
          email_notifications: notifRes.data.email_notifications ?? true,
        })
      }

      setLoading(false)
    }

    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const flash = (text: string) => {
    setMessage(text)
    window.setTimeout(() => setMessage(''), 2200)
  }

  const savePrivacy = async (next: PrivacyData) => {
    if (!userId) return
    setPrivacy(next)
    setSaving(true)
    const { error } = await supabase
      .from('user_privacy')
      .upsert({ user_id: userId, ...next }, { onConflict: 'user_id' })
    setSaving(false)
    if (error) {
      flash('No se pudo guardar la privacidad')
    } else {
      flash('Privacidad actualizada')
    }
  }

  const saveNotifications = async (next: NotificationPrefs) => {
    if (!userId) return
    setNotifications(next)
    setSaving(true)
    const { error } = await supabase
      .from('user_notification_preferences')
      .upsert({ user_id: userId, ...next }, { onConflict: 'user_id' })
    setSaving(false)
    if (error) {
      flash('No se pudieron guardar las notificaciones')
    } else {
      flash('Notificaciones actualizadas')
    }
  }

  const saveSettings = async (next: SettingsData) => {
    if (!userId) return
    setSettings(next)
    setSaving(true)
    const { error } = await supabase
      .from('user_settings')
      .upsert({ user_id: userId, ...next }, { onConflict: 'user_id' })
    setSaving(false)
    if (error) {
      flash('No se pudo guardar la configuración')
    } else {
      flash('Configuración actualizada')
    }
  }

  const themeOptions: { value: Theme; label: string; description: string }[] = [
    { value: 'system', label: 'Predeterminado del sistema', description: 'Se adapta a tu dispositivo.' },
    { value: 'light', label: 'Claro', description: 'Fondo claro para leer de día.' },
    { value: 'dark', label: 'Oscuro', description: 'Fondo oscuro para descansar la vista.' },
  ]

  if (loading) {
    return (
      <div>
        <header className="sticky top-14 z-10 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
          <div className="h-5 w-40 animate-pulse rounded bg-muted" />
        </header>
        <div className="space-y-4 p-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="h-14 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <header className="sticky top-14 z-10 border-b border-border bg-background/85 p-4 backdrop-blur-md lg:top-0">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Configuración</h1>
            <p className="text-sm text-muted-foreground">@{account.username}</p>
          </div>
          {saving && <span className="text-xs text-muted-foreground">Guardando...</span>}
        </div>
      </header>

      {message && (
        <div className="border-b border-border bg-accent/10 px-4 py-3 text-sm text-accent">
          {message}
        </div>
      )}

      <div className="flex overflow-x-auto border-b border-border">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-w-max flex-1 px-4 py-3 text-sm font-semibold transition hover:bg-muted ${
              tab === item.id
                ? 'border-b-2 border-accent text-foreground'
                : 'text-muted-foreground'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'account' && (
        <div>
          <SectionTitle
            title="Información de la cuenta"
            description="Datos básicos de tu cuenta de Nidus."
          />
          <div className="space-y-1 border-b border-border px-4 py-4">
            <p className="text-sm text-muted-foreground">Nombre público</p>
            <p className="font-medium">{account.display_name || account.username}</p>
          </div>
          <div className="space-y-1 border-b border-border px-4 py-4">
            <p className="text-sm text-muted-foreground">Nombre de usuario</p>
            <p className="font-medium">@{account.username}</p>
          </div>
          <div className="space-y-1 border-b border-border px-4 py-4">
            <p className="text-sm text-muted-foreground">Correo electrónico</p>
            <p className="font-medium">{account.email || 'No disponible'}</p>
          </div>
          <div className="px-4 py-4">
            <Link
              href="/profile"
              className="inline-flex rounded-full border border-border px-4 py-2 text-sm font-semibold transition hover:bg-muted"
            >
              Editar perfil
            </Link>
          </div>
        </div>
      )}

      {tab === 'privacy' && (
        <div>
          <SectionTitle
            title="Privacidad y seguridad"
            description="Controla quién puede ver e interactuar con tu cuenta."
          />
          <Toggle
            label="Cuenta privada"
            description="Solo las personas que apruebes podrán ver tus publicaciones."
            checked={privacy.is_private}
            onChange={(value) => savePrivacy({ ...privacy, is_private: value })}
          />
          <Toggle
            label="Permitir etiquetas"
            description="Permite que otras personas te mencionen en sus publicaciones."
            checked={privacy.allow_tagging}
            onChange={(value) => savePrivacy({ ...privacy, allow_tagging: value })}
          />
          <div className="px-4 py-4 text-sm text-muted-foreground">
            Los cambios de privacidad se guardan automáticamente.
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div>
          <SectionTitle
            title="Preferencias de notificaciones"
            description="Elige qué interacciones quieres recibir."
          />
          <Toggle
            label="Me gusta"
            description="Cuando a alguien le gusta una de tus publicaciones."
            checked={notifications.push_likes}
            onChange={(value) => saveNotifications({ ...notifications, push_likes: value })}
          />
          <Toggle
            label="Reposts"
            description="Cuando alguien repostea una de tus publicaciones."
            checked={notifications.push_retweets}
            onChange={(value) => saveNotifications({ ...notifications, push_retweets: value })}
          />
          <Toggle
            label="Respuestas"
            description="Cuando alguien responde a tu publicación."
            checked={notifications.push_replies}
            onChange={(value) => saveNotifications({ ...notifications, push_replies: value })}
          />
          <Toggle
            label="Nuevos seguidores"
            description="Cuando alguien empieza a seguirte."
            checked={notifications.push_follows}
            onChange={(value) => saveNotifications({ ...notifications, push_follows: value })}
          />
          <Toggle
            label="Correos electrónicos"
            description="Recibe avisos por correo sobre actividad importante."
            checked={notifications.email_notifications}
            onChange={(value) => saveNotifications({ ...notifications, email_notifications: value })}
          />
        </div>
      )}

      {tab === 'appearance' && (
        <div>
          <SectionTitle
            title="Pantalla"
            description="Personaliza cómo se ve Nidus."
          />

          <div className="border-b border-border px-4 py-4">
            <p className="text-sm font-medium text-foreground">Tema</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Elige el aspecto de la aplicación.
            </p>
            <div className="mt-4 space-y-2">
              {themeOptions.map((option) => (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-center justify-between gap-4 rounded-xl border px-4 py-3 transition ${
                    theme === option.value
                      ? 'border-accent bg-accent/5'
                      : 'border-border hover:bg-muted/40'
                  }`}
                >
                  <span>
                    <span className="block text-sm font-medium">{option.label}</span>
                    <span className="block text-sm text-muted-foreground">
                      {option.description}
                    </span>
                  </span>
                  <input
                    type="radio"
                    name="theme"
                    value={option.value}
                    checked={theme === option.value}
                    onChange={() => setTheme(option.value)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>
              ))}
            </div>
          </div>

          <Toggle
            label="Reproducción automática de videos"
            description="Los videos se reproducirán automáticamente cuando estén disponibles."
            checked={settings.autoplay_videos}
            onChange={(value) => saveSettings({ ...settings, autoplay_videos: value })}
          />

          <div className="border-b border-border px-4 py-4">
            <p className="text-sm font-medium text-foreground">Idioma</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Idioma de la interfaz.
            </p>
            <select
              value={settings.language}
              onChange={(event) => saveSettings({ ...settings, language: event.target.value })}
              className="mt-3 w-full max-w-xs rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
            >
              <option value="es">Español</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>
      )}
    </div>
  )
}
