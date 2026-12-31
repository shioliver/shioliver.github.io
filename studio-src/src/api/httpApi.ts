import type { ApiService } from './service';
import { http } from './http';

const enc = encodeURIComponent;

/** 对接 FastAPI 的实现，路径见 docs/openapi.yaml */
export const httpApi: ApiService = {
  login: (body) => http('/auth/login', { method: 'POST', json: body, auth: false }),
  me: () => http('/auth/me'),
  listScenes: () => http('/scenes'),
  createScene: (body) => http('/scenes', { method: 'POST', json: body }),
  getScene: (id) => http(`/scenes/${enc(id)}`),
  saveScene: (scene) => http(`/scenes/${enc(scene.id)}`, { method: 'PUT', json: scene }),
  deleteScene: (id) => http(`/scenes/${enc(id)}`, { method: 'DELETE' }),
  publishScene: (id) => http(`/scenes/${enc(id)}/publish`, { method: 'POST' }),
  getPublishedScene: (slug) => http(`/public/scenes/${enc(slug)}`, { auth: false }),
  uploadAsset: (sceneId, file, meta) => {
    const fd = new FormData();
    fd.append('file', file, meta.name);
    fd.append('name', meta.name);
    fd.append('w', String(meta.w));
    fd.append('h', String(meta.h));
    fd.append('kind', meta.kind || 'image');
    return http(`/scenes/${enc(sceneId)}/assets`, { method: 'POST', body: fd });
  },
  deleteAsset: (sceneId, assetId) => http(`/scenes/${enc(sceneId)}/assets/${enc(assetId)}`, { method: 'DELETE' }),
  uploadTargetMind: (sceneId, data, hash) =>
    http(`/scenes/${enc(sceneId)}/target-mind?hash=${enc(hash)}`, {
      method: 'PUT',
      body: new Blob([data], { type: 'application/octet-stream' }),
      headers: { 'Content-Type': 'application/octet-stream' },
    }),
  getStats: (sceneId, range) => http(`/scenes/${enc(sceneId)}/stats?range=${range}`),
  track: (evt) => http('/public/events', { method: 'POST', json: evt, auth: false, keepalive: true }),
};
