import { Loader2 } from 'lucide-react';

export function PageLoader({ text = '加载中…' }: { text?: string }) {
  return (
    <div className="grid h-full min-h-[50vh] place-items-center">
      <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm text-muted-foreground shadow-soft">
        <Loader2 className="size-4 animate-spin text-primary" />
        {text}
      </div>
    </div>
  );
}
export function PageError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="grid h-full min-h-[50vh] place-items-center p-6 text-center">
      <div className="max-w-sm rounded-3xl bg-white p-6 shadow-soft">
        <div className="text-base font-semibold">加载失败</div>
        <p className="mt-2 text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
        {onRetry ? (
          <button onClick={onRetry} className="mt-4 h-9 rounded-full bg-primary px-5 text-sm font-medium text-white">
            重试
          </button>
        ) : null}
      </div>
    </div>
  );
}
