/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_USE_MOCK?: string;
  readonly VITE_AUTH_REQUIRED?: string;
  readonly VITE_ROUTER?: string;
  readonly VITE_PUBLIC_ORIGIN?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
