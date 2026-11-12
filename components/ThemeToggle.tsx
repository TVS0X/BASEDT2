'use client'

import { useTheme, type Theme } from '@/components/ThemeProvider'

const order: Theme[] = ['system', 'light', 'dark']

const labels: Record<Theme, string> = {
  system: 'Sistema',
  light: 'Claro',
  dark: 'Oscuro',
}

function ThemeIcon({ theme }: { theme: Theme }) {
  if (theme === 'light') {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
    )
  }

  if (theme === 'dark') {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
        <path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z" />
      </svg>
    )
  }

  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  )
}

export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme()

  const cycle = () => {
    const index = order.indexOf(theme)
    setTheme(order[(index + 1) % order.length])
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={cycle}
        aria-label={`Tema: ${labels[theme]}. Cambiar tema`}
        title={`Tema: ${labels[theme]}`}
        className="rounded-full border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        <ThemeIcon theme={theme} />
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={cycle}
      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
    >
      <ThemeIcon theme={theme} />
      <span>Tema: {labels[theme]}</span>
    </button>
  )
}
