import { Suspense } from 'react'
import PublicProfilePage from './profile-client'
import TweetSkeleton from '@/components/TweetSkeleton'

export const instant = false

function ProfileSkeleton() {
  return (
    <div>
      <div className="border-b border-border p-4">
        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-32 w-full animate-pulse bg-muted" />
      {[0, 1, 2].map((key) => (
        <TweetSkeleton key={key} />
      ))}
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
