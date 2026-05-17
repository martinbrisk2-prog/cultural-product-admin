# Vercel 部署说明

## GitHub 仓库

需要上传这些文件到仓库根目录：

- `index.html`
- `app.js`
- `styles.css`
- `server.js`
- `store.json`
- `package.json`
- `build.js`
- `vercel.json`
- `.env.example`
- `.gitignore`
- `api/store.js`

不要上传：

- `cloudflared.exe`
- `cloudflared*.log`
- `dist/`
- `node_modules/`
- `.env`

## Vercel 配置

```text
Framework Preset: Other
Build Command: npm run build
Output Directory: dist
Install Command: npm install
```

## 环境变量

预览版可以先不配置环境变量。

如果需要多人公网保存和实时同步，需要在 Vercel 项目中配置：

```text
KV_REST_API_URL=
KV_REST_API_TOKEN=
STORE_KEY=commerce-product-admin-store
```

`KV_REST_API_URL` 和 `KV_REST_API_TOKEN` 来自 Vercel KV 或 Upstash Redis。
