import { Suspense } from 'react'
import ConnectionsClient from './connections-client'

function ConnectionsSkeleton() {
  return (
    <div>
      <div className="border-b border-border p-4">
        <div className="h-5 w-32 animate-pulse rounded bg-muted" />
      </div>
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
  )
}

async function ConnectionsRoute({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  return <ConnectionsClient username={decodeURIComponent(username)} />
}

export const instant = false

export default function Page({ params }: { params: Promise<{ username: string }> }) {
  return (
    <Suspense fallback={<ConnectionsSkeleton />}>
      <ConnectionsRoute params={params} />
    </Suspense>
  )
}
