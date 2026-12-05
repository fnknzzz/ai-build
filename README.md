# LocalForge

一个运行在本地浏览器中的 AI 网页构建器。连接 OpenRouter、OpenAI、DeepSeek 或自定义 OpenAI-compatible API 后，可以通过自然语言生成或持续修改单文件网页。

## 功能

- OpenRouter OAuth PKCE 登录与 API Key 连接
- OpenAI、DeepSeek 预设连接
- 自定义 Base URL、Secret Key 和模型名
- 从已连接 Provider 动态加载模型列表
- 流式生成完整 HTML、CSS 和 JavaScript
- 生成与页面视觉一致的内嵌 favicon，并用作本地会话项目图标
- 隔离 iframe 本地预览
- 桌面、平板、手机和自由尺寸预览；自由模式支持拖拽调整宽高
- HTML 源码只读查看、语法高亮与自动格式化
- 原始 HTML 复制和下载
- 多会话工作区：左侧 `+` 新建独立会话，点击项目标题切换历史会话
- 每个会话的页面、对话、输入草稿、模型选择、预览标签、设备模式和自由尺寸均在浏览器本地持久化
- Atoms 风格的双栏构建工作台

## 本地运行

```bash
npm install
npm run dev
```

访问终端输出的本地地址，默认是 `http://localhost:5173`。

## 在线访问与自动发布

GitHub Pages 地址：<https://fnknzzz.github.io/ai-build/>

推送到 `main` 后，[Deploy to GitHub Pages](https://github.com/fnknzzz/ai-build/actions/workflows/deploy-pages.yml) workflow 会自动执行 `npm ci`、类型检查、Vite 构建和 Pages 部署，也支持在 Actions 页面手动触发。线上构建会根据 `GITHUB_REPOSITORY` 自动把 Vite `base` 设置为 `/ai-build/`，本地开发仍使用 `/`。

仓库首次启用 Pages 时，需要在 GitHub 的 `Settings → Pages → Build and deployment` 中确认 Source 为 `GitHub Actions`。Secret Key 不参与构建，也不会进入 Pages 静态文件；访问者需要在自己的浏览器标签页中连接模型。

## 可用命令

- `npm run dev`：启动开发服务器
- `npm run build`：执行类型检查并构建生产版本
- `npm run lint`：检查代码规范
- `npm run preview`：预览生产构建

## 凭证与数据

- Provider Secret Key 只保存在当前标签页的 `sessionStorage`，不会写入源码、对话记录或 `localStorage`。
- 所有会话的页面 HTML、对话记录、输入草稿、模型选择和预览 UI 状态保存在浏览器 `localStorage`，不会上传到项目服务器。
- 旧版 `localforge.project.v1` 单项目数据会在首次打开时自动迁移为第一个本地会话，不会因为启用多会话而被清空。
- 生成模型会收到当前需求和当前页面 HTML，用于完成创建或迭代。
- 生成页面通过带沙箱限制的 `iframe srcDoc` 运行，但下载并独立打开前仍应审查模型生成代码。

## 代码查看

“代码”视图使用 Prettier 在展示层自动格式化完整 HTML，并由 highlight.js 提供 HTML 以及内嵌 `<style>` CSS、`<script>` JavaScript 的分语言语法高亮和行号。格式化任务会在后台提前执行，并使用有界内存缓存复用相同 HTML 的结果；首次尚未完成时只显示稳定等待态，完成后再一次性展示代码，避免原始代码切换为格式化代码时闪烁。当前为只读模式，不会因为格式化或查看代码而改写预览、项目存储和下载内容。

预览面板与代码面板始终保持挂载，切换时只改变显示状态，不重新创建 iframe 或代码查看器。因此预览页面运行状态、代码滚动位置和格式化结果可以在切换后继续保留。

自由尺寸拖拽使用 Pointer Capture，并在拖拽完成、取消、捕获丢失或窗口失焦时统一恢复 iframe 点击能力。

## 本地会话

最左侧 `+` 会直接创建并切换到一个全新的会话，不再覆盖当前项目。每个会话都会在左侧栏生成一个独立图标和序号，可以直接点击切换；点击聊天面板顶部的会话标题或右侧更多按钮，也可以查看带标题和更新时间的完整历史会话列表。第一次在未命名会话中提交需求时，会使用该需求的前 22 个字符生成便于识别的本地标题。

模型生成协议会要求页面在 `<head>` 中提供自包含的 `data:image` favicon。生成完成后，工作台会解析该 favicon、保存到当前会话，并同步显示在左侧栏和历史会话列表；兼容已有 HTML 中的 HTTP/HTTPS favicon。未提供或格式不安全时使用默认星形图标。

会话之间独立保存生成页面、对话、未发送的输入、当前模型、预览/代码标签、设备预览模式和自由尺寸。切换发生在生成过程中时，当前生成会被停止并留在原会话，避免异步结果写入另一个会话。Provider 连接可以在当前标签页内复用，但 Secret Key 仍只进入 `sessionStorage`，不会混入任何会话数据。

## 模型 API 接入

- 内置 Provider：OpenRouter、OpenAI、DeepSeek。
- 自定义 Provider 首期按 OpenAI-compatible `GET /models` 与 `POST /chat/completions` 接入。
- 自定义 Base URL 默认必须使用 HTTPS；`localhost` 和 `127.0.0.1` 可使用 HTTP 调试。
- 纯前端直连依赖服务商允许浏览器 CORS；不支持时需要后续增加本地或服务端代理。
- 仅自定义 API 的连接区域会提前提示 CORS 要求：API 需要允许浏览器来源以及 `Authorization`、`Content-Type` 请求头；自定义 API 疑似跨域失败时会返回针对性错误。内置 OpenRouter、OpenAI、DeepSeek 官方路径不显示该提示。
