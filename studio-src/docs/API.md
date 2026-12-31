# 后端对接说明

前端已经完成，**后端只需要实现 `docs/openapi.yaml` 里的 14 个接口**，然后把前端环境变量 `VITE_USE_MOCK` 改成 `false`。

## 关键约定
| 项目 | 约定 |
| --- | --- |
| 前缀 | `/api`（`VITE_API_BASE_URL`，Nginx 反代到 Uvicorn:8000） |
| 鉴权 | JWT，`Authorization: Bearer <token>`；`/public/*` 无需登录 |
| 错误 | FastAPI 默认 `{"detail": "..."}`，前端直接弹出 detail 文案；401 自动退出登录 |
| 场景存储 | 整份 `Scene` JSON（草稿、已发布各一份），推荐 PostgreSQL JSONB |
| 素材 | `POST /scenes/{id}/assets` 收 multipart，存文件后返回 `Asset`（`src` 为可访问 URL，`hash` 为内容哈希） |
| 识别数据 | 浏览器生成 `.mind` 二进制后 `PUT /scenes/{id}/target-mind?hash=` 上传，后端只存文件、返回 URL |
| 统计 | `POST /public/events` 埋点入库，`GET /scenes/{id}/stats` 汇总 |
| CORS | 同域部署（Nginx）不需要；分域部署需允许前端域名 |

## 发布流程（前端已实现）
1. `PUT /scenes/{id}` 保存草稿
2. 识别图 hash 变化时：浏览器生成 `.mind` → `PUT /scenes/{id}/target-mind` → 再保存一次草稿（写入 mindUrl / mindHash）
3. `POST /scenes/{id}/publish`：后端把草稿复制为已发布版本
4. 游客手机：`GET /public/scenes/{slug}` 读取已发布版本

## 前端代码位置
- 接口定义：`src/api/service.ts`（接口）、`src/api/httpApi.ts`（真实请求）、`src/api/mockApi.ts`（演示数据）
- 数据类型：`src/types/scene.ts`、`src/types/api.ts`；Python 版见 `docs/backend_models.py`

## Agent 的模型调用
- 演示阶段：浏览器直接调用 OpenAI 兼容的 `/chat/completions`（默认 GPT-6.3，DeepSeek 已预留），Key 只存在用户本机浏览器。代码在 `src/features/agent/`。
- 正式上线：后端提供代理 `POST /api/llm/chat/completions`，请求体原样转发给模型（LiteLLM 即可），Key 保存在后端。前端在「模型接口」页把接口地址改成 `/api/llm`，Key 填任意值或由后端忽略即可，代码不用改。
- Agent 只通过工具修改场景（plan_ar_scene、translate_items、update_object、add_label、add_image、remove_object、set_narration、set_title），提示词和工具定义见 `src/features/agent/prompts.ts`。


## 2027-01 新增字段（对标 Kivicube）

后端保存场景时原样存取即可，前端会自动补默认值。

| 位置 | 字段 | 说明 |
|---|---|---|
| Asset | `kind` | `image` / `gif` / `video` / `model`（GLB）/ `audio`，上传接口表单新增 `kind` |
| SceneObject | `type` | 新增 `model` / `video` / `gif` |
| SceneObject | `media` | `{ loop, muted, chroma, similarity, modelAnim }` 视频循环、静音、抠像颜色与容差、模型动画 |
| SceneObject | `keyframes` / `kfLoop` | 关键帧 `[{ t, position, rotation, scale }]`，第 0 秒为物体本身位置 |
| SceneObject.click | `action: 'sound'`、`sound` | 点击播放音效（音频素材 id） |
| SceneSettings | `landing` | 落地页 `{ enabled, title, subtitle, button, theme, bg }` |
| SceneSettings | `bgm` / `photo` | 背景音乐素材 id；是否显示拍照分享按钮 |
| AnalyticsEvent | `type` | 新增 `photo`、`float_open` |

纯网页版（无后端）发布：作品写入 GitHub 仓库 `works/<slug>/`（scene.json、a/素材、targets.mind），合集写入 `works/c-<slug>/`（collection.json、targets.mind）。接入后端后可改为对象存储。
