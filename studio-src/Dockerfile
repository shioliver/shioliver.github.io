# ---------- 构建 ----------
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .
ARG VITE_API_BASE_URL=/api
ARG VITE_BASE=/
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL VITE_BASE=$VITE_BASE VITE_USE_MOCK=false
RUN npm run build

# ---------- 运行：Nginx 托管静态文件 + 反代 /api 到 FastAPI ----------
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
