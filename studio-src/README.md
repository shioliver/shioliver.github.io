# AR Studio · AR 创作工作台

每个用户的个人 AR 创作空间：上传图片、用一句话描述效果，**Agent 自动生成 AR 场景**；在 3D 编辑器里继续用对话或手动调整；发布后用手机扫码、对准海报即可看到同样的效果。川村村街导览是第一个模板。

## 技术栈
React 18 + TypeScript + Vite 6 + Tailwind CSS 4 + shadcn/ui 组件规范（Radix）+ TanStack Query + Zustand + React Router；
3D 用 three.js 0.160，图像识别用 MindAR 1.2.5（已随项目打包在 `src/vendor/mindar`）。
后端按约定使用 FastAPI，接口见 `docs/openapi.yaml`、`docs/API.md`。

## 本地运行
```bash
npm install
npm run dev          # http://localhost:5173 ，默认使用演示数据，不需要后端
npm run typecheck    # 类型检查
npm run build        # 产物在 dist/
```
接本地 FastAPI：新建 `.env.local` 写入 `VITE_USE_MOCK=false`，`/api` 会转发到 `http://localhost:8000`。

## 环境变量
见 `.env.example`：`VITE_API_BASE_URL`、`VITE_USE_MOCK`、`VITE_AUTH_REQUIRED`、`VITE_ROUTER`、`VITE_BASE`、`VITE_PUBLIC_ORIGIN`。

## 页面
| 路由 | 说明 |
| --- | --- |
| `/` | 个人工作台：Agent 创作输入框、我的作品、模板 |
| `/settings` | 模型接口：GPT-6.3（主用）/ DeepSeek / 其他兼容接口 |
| `/editor/:sceneId` | 场景编辑器（参考 Kivicube） |
| `/guide` | 手机导览入口：手机预览框、二维码、打印海报 |
| `/guide/:slug` | 游客手机页（公开访问） |
| `/integration` | 接口联调：当前模式、接口清单、连接测试 |
| `/login` | 登录（`VITE_AUTH_REQUIRED=true` 时启用） |

## 目录
```
src/
├── api/            # 唯一的后端访问层（httpApi 真实接口 / mockApi 演示数据）
├── hooks/api.ts    # TanStack Query 查询与变更
├── stores/         # Zustand：editor（草稿、撤销重做）、auth（JWT）
├── features/
│   ├── scene/      # 场景数据规范化、three.js 运行时（编辑器与手机端共用）、发布检查
│   ├── editor/     # 3D 视口、素材/图层面板、属性面板、发布弹窗
│   └── guide/      # 手机端：AR / 悬浮舞台、讲解播放器、多语言文案
├── components/     # ui（shadcn 风格组件）、layout、charts
├── pages/          # 路由页面（按需加载）
└── vendor/mindar/  # MindAR 预编译文件
docs/               # openapi.yaml、API.md、backend_models.py
```

## 部署（Docker + Nginx）
```bash
docker build -t chuancun-ar-studio .
```
`nginx.conf` 已包含前端路由回退和 `/api`、`/media` 反向代理（后端服务名 `backend:8000`）。
手机相机必须在 **HTTPS** 下才能打开，请在外层配置证书。
