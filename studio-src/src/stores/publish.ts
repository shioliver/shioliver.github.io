/* 发布到 GitHub Pages 的设置（保存在浏览器本地） */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface PublishConfig {
  owner: string;
  repo: string;
  branch: string;
  /** 仓库里存放作品的文件夹 */
  dir: string;
  token: string;
  remember: boolean;
}
interface PublishState extends PublishConfig {
  patch: (p: Partial<PublishConfig>) => void;
}
export const usePublishStore = create<PublishState>()(
  persist(
    (set) => ({
      owner: 'shioliver',
      repo: 'shioliver.github.io',
      branch: 'main',
      dir: 'works',
      token: '',
      remember: true,
      patch: (p) => set(p),
    }),
    {
      name: 'ar-studio-publish',
      partialize: (s) => ({ owner: s.owner, repo: s.repo, branch: s.branch, dir: s.dir, remember: s.remember, token: s.remember ? s.token : '' }),
    },
  ),
);
export const publishReady = (c: PublishConfig) => !!(c.owner && c.repo && c.branch && c.token);
