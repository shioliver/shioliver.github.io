import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { fetchPublishedCollection } from '@/lib/publish';
import type { AssetKind, Scene } from '@/types/scene';
import type { CreateSceneRequest, LoginRequest, StatsRange } from '@/types/api';

export const qk = {
  scenes: ['scenes'] as const,
  scene: (id: string) => ['scene', id] as const,
  published: (slug: string) => ['published', slug] as const,
  stats: (id: string, range: StatsRange) => ['stats', id, range] as const,
  me: ['me'] as const,
};

export const useScenes = () => useQuery({ queryKey: qk.scenes, queryFn: () => api.listScenes() });
export const useScene = (id: string) =>
  useQuery({ queryKey: qk.scene(id), queryFn: () => api.getScene(id), enabled: !!id, staleTime: Infinity, refetchOnWindowFocus: false });
export const usePublishedScene = (slug: string) =>
  useQuery({ queryKey: qk.published(slug), queryFn: () => api.getPublishedScene(slug), enabled: !!slug, retry: 1, refetchOnWindowFocus: false });
export const usePublishedCollection = (slug: string) =>
  useQuery({ queryKey: ['collection', slug], queryFn: () => fetchPublishedCollection(slug), enabled: !!slug, retry: 1, refetchOnWindowFocus: false });
export const useStats = (id: string, range: StatsRange) =>
  useQuery({ queryKey: qk.stats(id, range), queryFn: () => api.getStats(id, range), enabled: !!id });

export function useSaveScene() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scene: Scene) => api.saveScene(scene),
    onSuccess: (saved) => {
      qc.setQueryData(qk.scene(saved.id), saved);
      qc.invalidateQueries({ queryKey: qk.scenes });
    },
  });
}
export function usePublishScene() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.publishScene(id),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: qk.scenes });
      qc.invalidateQueries({ queryKey: qk.published(r.slug) });
    },
  });
}
export function useCreateScene() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: CreateSceneRequest) => api.createScene(b), onSuccess: () => qc.invalidateQueries({ queryKey: qk.scenes }) });
}
export function useUploadAsset() {
  return useMutation({ mutationFn: (v: { sceneId: string; file: Blob; name: string; w: number; h: number; kind?: AssetKind }) => api.uploadAsset(v.sceneId, v.file, { name: v.name, w: v.w, h: v.h, kind: v.kind }) });
}
export const useLogin = () => useMutation({ mutationFn: (b: LoginRequest) => api.login(b) });
