import { Suspense } from 'react'
import TweetClient from './tweet-client'

function TweetSkeleton() {
  return (
    <div>
      <div className="border-b border-border p-4">
        <div className="h-6 w-32 animate-pulse rounded bg-muted" />
      </div>
      <div className="border-b border-border p-4">
        <div className="flex gap-3">
          <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
          <div className="flex-1 space-y-3">
            <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
            <div className="h-4 w-full animate-pulse rounded bg-muted" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
          </div>
        </div>
      </div>
    </div>
  )
}

async function TweetRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <TweetClient tweetId={id} />
}

export const instant = false

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<TweetSkeleton />}>
      <TweetRoute params={params} />
    </Suspense>
  )
}
