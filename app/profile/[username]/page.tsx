import { Suspense } from 'react'
import PublicProfilePage from './profile-client'

function ProfileSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-black text-white">
      <p className="text-zinc-400">Cargando perfil...</p>
    </div>
  )
}

async function ProfileRoute({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  return <PublicProfilePage username={decodeURIComponent(username)} />
}

export default function Page({ params }: { params: Promise<{ username: string }> }) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileRoute params={params} />
    </Suspense>
  )
}
