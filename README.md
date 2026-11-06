# Nidus

Red social minimalista estilo Twitter: publicar tweets, dar likes, hacer retweets y editar tu perfil.

Construida con **Next.js 16**, **React 19**, **Tailwind CSS 4**, **TypeScript** y **Supabase** (Auth + Postgres con Row Level Security).

## Funcionalidad

- Registro e inicio de sesión con Supabase Auth (email/contraseña).
- Feed global con publicaciones ordenadas por fecha.
- Crear tweets (máximo 280 caracteres).
- Likes y retweets con estado visual por usuario.
- Perfil propio con edición de nombre público y biografía.
- Perfil creado automáticamente al registrarse mediante un trigger de Postgres.

## Requisitos

- Node.js 20+
- Una cuenta y un proyecto de Supabase

## Configuración

1. Instala dependencias:

```bash
npm install
```

2. Copia el archivo de variables de entorno y rellénalo con los datos de tu proyecto:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu_publishable_key
```

> Usa la **publishable key**, nunca la secret key. La secret key salta RLS y no debe llegar al navegador.

3. Arranca el servidor de desarrollo:

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm run start` | Servir el build |
| `npm run lint` | ESLint |

## Estructura

```
app/
├── auth/callback/route.ts  # Canjea el código del correo de confirmación
├── login/page.tsx          # Registro e inicio de sesión
├── profile/page.tsx        # Perfil del usuario actual
├── layout.tsx
└── page.tsx                # Feed principal
lib/
└── supabase.ts             # Cliente de Supabase para el navegador
```

## Base de datos

Tablas en `public`: `profiles`, `tweets`, `likes`, `follows`, `retweets`.

- RLS activado en todas.
- `profiles` se crea desde el trigger `on_auth_user_created` sobre `auth.users`.
- Lecturas públicas; escrituras restringidas al dueño de la fila.

## Seguridad

- `.env.local` está en `.gitignore`. No lo subas al repositorio.
- Activa **Confirm email** en Supabase antes de desplegar a producción.
- Rota cualquier secret key que se haya compartido fuera del dashboard.
