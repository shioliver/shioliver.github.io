/* 界面偏好：界面语言（中文 / English），保存在本机 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type UiLang = 'zh' | 'en';
export const useUiStore = create<{ lang: UiLang; setLang: (l: UiLang) => void }>()(
  persist((set) => ({ lang: 'zh', setLang: (lang) => set({ lang }) }), { name: 'ar-studio-ui' }),
);
/** 简单的双语文字：tr('工作台', 'Workbench') */
export function useTr() {
  const lang = useUiStore((s) => s.lang);
  return (zh: string, en: string) => (lang === 'en' ? en : zh);
}
