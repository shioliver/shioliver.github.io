# 后端对接说明

前端已经完成，**后端只需要实现 `docs/openapi.yaml` 里的 13 个接口**，然后把前端环境变量 `VITE_USE_MOCK` 改成 `false`。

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
