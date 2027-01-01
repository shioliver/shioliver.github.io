/* 出错兜底：页面某个部分出错时不再白屏，显示说明和「重试」按钮 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { AlertTriangle, RotateCcw } from 'lucide-react';

const LOG_KEY = 'ar-studio-errors';
/** 把错误记在本机（最多 20 条），方便以后排查 */
export function logError(e: unknown, where: string) {
  try {
    const list = JSON.parse(localStorage.getItem(LOG_KEY) || '[]') as unknown[];
    list.unshift({ at: new Date().toISOString(), where, msg: e instanceof Error ? e.message : String(e), stack: e instanceof Error ? (e.stack || '').slice(0, 800) : '' });
    localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    /* 存不了就算了 */
  }
}
/** 发布新版本后，旧页面去加载已经不存在的代码文件，会报这一类错：刷新一次就好 */
const isStaleChunk = (e: unknown) => /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|error loading dynamically/i.test(e instanceof Error ? e.message : String(e));

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const stale = isStaleChunk(error);
  const reload = () => {
    if (stale) window.location.reload();
    else if (onRetry) onRetry();
    else window.location.reload();
  };
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-background p-6 text-center">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-soft ring-1 ring-border">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-amber-50 text-amber-600"><AlertTriangle className="size-6" /></div>
        <div className="text-base font-semibold">{stale ? '网站刚刚更新了' : '这里出了点问题'}</div>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{stale ? '刷新一下就能用新版本，作品不会丢。' : '你的作品已经自动保存，刷新后可以继续。'}</p>
        {!stale ? <p className="mt-2 line-clamp-3 rounded-xl bg-muted/60 px-3 py-2 text-left font-mono text-[11px] text-slate-500">{error instanceof Error ? error.message : String(error)}</p> : null}
        <div className="mt-4 flex justify-center gap-2">
          <button onClick={reload} className="flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-semibold text-white"><RotateCcw className="size-4" />{stale ? '刷新' : '重试'}</button>
          <button onClick={() => { window.location.hash = '#/'; window.location.reload(); }} className="h-10 rounded-full px-4 text-sm text-slate-600 ring-1 ring-border">回到首页</button>
        </div>
      </div>
    </div>
  );
}

/** 路由出错（页面代码报错、加载失败）时显示 */
export function RouteError() {
  const err = useRouteError();
  logError(err, 'route');
  if (isRouteErrorResponse(err) && err.status === 404) return <ErrorView error={new Error('页面不存在')} />;
  return <ErrorView error={err} />;
}

/** 组件出错兜底（包住整个应用，路由之外的部分出错也能接住） */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    logError(error, 'boundary ' + (info.componentStack || '').split('\n')[1]?.trim());
  }
  render() {
    return this.state.error ? <ErrorView error={this.state.error} onRetry={() => this.setState({ error: null })} /> : this.props.children;
  }
}
