import { Suspense } from 'react'
import SearchClient from './search-client'
import TweetSkeleton from '@/components/TweetSkeleton'

function SearchSkeleton() {
  return (
    <div>
      <div className="border-b border-border p-4">
        <div className="h-5 w-24 animate-pulse rounded bg-muted" />
        <div className="mt-3 h-10 w-full animate-pulse rounded-full bg-muted" />
      </div>
      {[0, 1, 2].map((key) => (
        <TweetSkeleton key={key} />
      ))}
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <SearchClient />
    </Suspense>
  )
}
