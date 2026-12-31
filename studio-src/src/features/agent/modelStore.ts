/* 模型接口配置（保存在浏览器本地）。演示阶段由浏览器直接调用 OpenAI 兼容接口 */
import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ProviderId = 'openai' | 'deepseek' | 'custom';
export interface ProviderPreset {
  id: ProviderId;
  name: string;
  baseUrl: string;
  model: string;
  vision: boolean;
  note: string;
}
export const PRESETS: Record<ProviderId, ProviderPreset> = {
  openai: { id: 'openai', name: 'OpenAI GPT-6.3', baseUrl: 'https://api.openai.com/v1', model: 'gpt-6.3', vision: true, note: '当前主用。能看图，可以直接在识别图上找到地标位置。' },
  deepseek: { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', vision: false, note: '已预留，后续再定。不能看图，只能按图片尺寸、透明度和文件名判断用途。' },
  custom: { id: 'custom', name: '其他 OpenAI 兼容接口', baseUrl: '', model: '', vision: false, note: '中转服务或自建代理，只要兼容 /chat/completions 格式即可。' },
};
export interface ProviderSettings {
  baseUrl: string;
  model: string;
  vision: boolean;
}
export interface ModelConfig extends ProviderSettings {
  provider: ProviderId;
  apiKey: string;
}
interface ModelState {
  provider: ProviderId;
  settings: Record<ProviderId, ProviderSettings>;
  keys: Record<ProviderId, string>;
  remember: boolean;
  /** 生成图片用的模型（OpenAI 兼容 /images/generations） */
  imageModel: string;
  setImageModel: (m: string) => void;
  setProvider: (p: ProviderId) => void;
  patch: (p: Partial<ProviderSettings>) => void;
  setKey: (k: string) => void;
  setRemember: (v: boolean) => void;
  resetProvider: () => void;
}
const fromPreset = (p: ProviderPreset): ProviderSettings => ({ baseUrl: p.baseUrl, model: p.model, vision: p.vision });
const EMPTY_KEYS: Record<ProviderId, string> = { openai: '', deepseek: '', custom: '' };

export const useModelStore = create<ModelState>()(
  persist(
    (set, get) => ({
      provider: 'openai',
      settings: { openai: fromPreset(PRESETS.openai), deepseek: fromPreset(PRESETS.deepseek), custom: fromPreset(PRESETS.custom) },
      keys: { ...EMPTY_KEYS },
      remember: true,
      imageModel: 'gpt-image-1',
      setImageModel: (imageModel) => set({ imageModel: imageModel.trim() }),
      setProvider: (provider) => set({ provider }),
      patch: (p) => {
        const { provider, settings } = get();
        set({ settings: { ...settings, [provider]: { ...settings[provider], ...p } } });
      },
      setKey: (k) => set({ keys: { ...get().keys, [get().provider]: k.trim() } }),
      setRemember: (remember) => set({ remember }),
      resetProvider: () => {
        const { provider, settings } = get();
        set({ settings: { ...settings, [provider]: fromPreset(PRESETS[provider]) } });
      },
    }),
    {
      name: 'ar-studio-model',
      partialize: (s) => ({ provider: s.provider, settings: s.settings, remember: s.remember, imageModel: s.imageModel, keys: s.remember ? s.keys : { ...EMPTY_KEYS } }),
    },
  ),
);

export function currentModelConfig(): ModelConfig {
  const s = useModelStore.getState();
  return { provider: s.provider, apiKey: s.keys[s.provider] || '', ...s.settings[s.provider] };
}
export function useModelConfig(): ModelConfig {
  const provider = useModelStore((s) => s.provider);
  const settings = useModelStore((s) => s.settings[s.provider]);
  const apiKey = useModelStore((s) => s.keys[s.provider]);
  return useMemo(() => ({ provider, apiKey: apiKey || '', ...settings }), [provider, settings, apiKey]);
}
