const e = import.meta.env;
const useMock = (e.VITE_USE_MOCK ?? 'true') !== 'false';

export const env = {
  apiBase: (e.VITE_API_BASE_URL || '/api').replace(/\/$/, ''),
  useMock,
  authRequired: e.VITE_AUTH_REQUIRED ? e.VITE_AUTH_REQUIRED === 'true' : !useMock,
  routerMode: e.VITE_ROUTER === 'hash' ? ('hash' as const) : ('browser' as const),
  publicOrigin: (e.VITE_PUBLIC_ORIGIN || '').replace(/\/$/, ''),
  baseUrl: import.meta.env.BASE_URL,
};

/** 应用内路径 → 可直接打开的完整网址（二维码、分享用） */
export function absoluteUrl(path: string) {
  const origin = env.publicOrigin || window.location.origin;
  const base = origin + env.baseUrl;
  const p = path.replace(/^\//, '');
  return env.routerMode === 'hash' ? `${base}#/${p}` : `${base}${p}`;
}
export const guidePath = (slug: string) => `/guide/${slug}`;
export const guideUrl = (slug: string) => absoluteUrl(guidePath(slug));
export const assetBase = (p: string) => env.baseUrl + p.replace(/^\//, '');
export const collectionUrl = (slug: string) => absoluteUrl(`/c/${slug}`);
