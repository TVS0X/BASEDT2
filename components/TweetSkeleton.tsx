export default function TweetSkeleton() {
  return (
    <div className="animate-pulse border-b border-border p-4">
      <div className="flex gap-3">
        <div className="h-10 w-10 shrink-0 rounded-full bg-muted" />
        <div className="flex-1 space-y-3 pt-1">
          <div className="h-3 w-1/3 rounded bg-muted" />
          <div className="h-3 w-5/6 rounded bg-muted" />
          <div className="h-3 w-2/3 rounded bg-muted" />
          <div className="flex gap-8 pt-2">
            <div className="h-3 w-10 rounded bg-muted" />
            <div className="h-3 w-10 rounded bg-muted" />
          </div>
        </div>
      </div>
    </div>
  )
}
