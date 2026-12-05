import type { OpenRouterModel } from '../types'

export type ProviderId = 'mock' | 'openrouter' | 'openai' | 'deepseek' | 'custom'

export interface ProviderConnection {
  id: ProviderId
  name: string
  baseUrl: string
  apiKey: string
  model: string
}

export interface ProviderPreset {
  id: ProviderId
  name: string
  description: string
  baseUrl: string
  defaultModel: string
  models: OpenRouterModel[]
}

const CONNECTION_STORAGE_KEY = 'localforge.provider.connection.v1'

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
  mock: {
    id: 'mock',
    name: 'Mock 调试',
    description: '固定返回同一个示例应用，不消耗模型额度',
    baseUrl: 'mock://localforge',
    defaultModel: 'mock/localforge-demo',
    models: [{ id: 'mock/localforge-demo', name: 'LocalForge Demo App' }],
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    description: '一个 Key 使用多家模型',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/auto',
    models: [
      { id: 'openrouter/auto', name: 'OpenRouter Auto' },
      { id: 'anthropic/claude-sonnet-4', name: 'Claude Sonnet 4' },
      { id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
      { id: 'openai/gpt-4.1-mini', name: 'GPT-4.1 Mini' },
    ],
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    description: '直接使用 OpenAI API Key',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    models: [
      { id: 'gpt-4.1-mini', name: 'GPT-4.1 Mini' },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
      { id: 'gpt-4.1', name: 'GPT-4.1' },
    ],
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    description: '使用 DeepSeek 官方开放平台',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek Chat' },
      { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner' },
    ],
  },
  custom: {
    id: 'custom',
    name: '自定义 API',
    description: '连接 OpenAI-compatible 服务',
    baseUrl: '',
    defaultModel: '',
    models: [],
  },
}

export const DEFAULT_CONNECTION: ProviderConnection = {
  id: 'mock',
  name: PROVIDER_PRESETS.mock.name,
  baseUrl: PROVIDER_PRESETS.mock.baseUrl,
  apiKey: '',
  model: PROVIDER_PRESETS.mock.defaultModel,
}

export function getStoredConnection(): ProviderConnection {
  try {
    const raw = sessionStorage.getItem(CONNECTION_STORAGE_KEY)
    if (!raw) return DEFAULT_CONNECTION
    const parsed = JSON.parse(raw) as Partial<ProviderConnection>
    if (!parsed.id || !(parsed.id in PROVIDER_PRESETS)) return DEFAULT_CONNECTION
    const preset = PROVIDER_PRESETS[parsed.id]
    return {
      id: parsed.id,
      name: parsed.name || preset.name,
      baseUrl: parsed.baseUrl || preset.baseUrl,
      apiKey: parsed.apiKey || '',
      model: parsed.model || preset.defaultModel,
    }
  } catch {
    return DEFAULT_CONNECTION
  }
}

export function storeConnection(connection: ProviderConnection) {
  sessionStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(connection))
}

export function clearConnection() {
  sessionStorage.removeItem(CONNECTION_STORAGE_KEY)
}

function normalizeBaseUrl(value: string) {
  return value.trim().replace(/\/+$/, '')
}

function assertSafeBaseUrl(value: string) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('请输入完整的 Base URL，例如 https://api.example.com/v1。')
  }
  const localHost = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHost)) {
    throw new Error('Base URL 必须使用 HTTPS；本地 localhost 调试可使用 HTTP。')
  }
}

function browserConnectionError(action: string, error: unknown, showCorsHint: boolean) {
  if (error instanceof TypeError) {
    return new Error(showCorsHint
      ? `${action}失败。请确认 API 支持浏览器跨域调用（CORS），并允许 Authorization 与 Content-Type 请求头。`
      : `${action}失败，请检查网络连接后重试。`)
  }
  return error
}

interface ModelListResponse {
  data?: Array<{ id?: string; name?: string }>
}

export async function fetchProviderModels(connection: ProviderConnection) {
  if (connection.id === 'mock') return PROVIDER_PRESETS.mock.models
  const baseUrl = normalizeBaseUrl(connection.baseUrl)
  assertSafeBaseUrl(baseUrl)
  let response: Response
  try {
    response = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${connection.apiKey}` },
    })
  } catch (error) {
    throw browserConnectionError('模型列表加载', error, connection.id === 'custom')
  }
  if (!response.ok) throw new Error(`模型列表加载失败（${response.status}）。`)
  const body = (await response.json()) as ModelListResponse
  return (body.data ?? [])
    .filter((model): model is { id: string; name?: string } => Boolean(model.id))
    .map((model) => ({ id: model.id, name: model.name || model.id }))
    .sort((first, second) => first.name.localeCompare(second.name))
}

export async function validateProviderConnection(connection: ProviderConnection) {
  if (connection.id === 'mock') return PROVIDER_PRESETS.mock.models
  if (!connection.apiKey.trim()) throw new Error('请输入 Secret Key。')
  if (!connection.model.trim()) throw new Error('请输入或选择模型名。')
  const baseUrl = normalizeBaseUrl(connection.baseUrl)
  assertSafeBaseUrl(baseUrl)
  return fetchProviderModels({ ...connection, baseUrl })
}

interface StreamChunk {
  choices?: Array<{ delta?: { content?: string } }>
  error?: { message?: string }
}

const SYSTEM_PROMPT = `You are an expert product designer and frontend engineer inside a local website builder.
Create polished, production-quality single-page websites from the user's request.

Hard requirements:
- Return exactly one complete HTML document, beginning with <!doctype html>.
- Put all CSS in a <style> tag and all JavaScript in a <script> tag.
- Create a distinctive favicon that matches the product and include it as a self-contained data:image SVG <link rel="icon"> in <head>.
- Do not use markdown fences and do not add explanations outside the HTML.
- The page must be responsive, accessible, and visually distinctive.
- Use working interactions where appropriate.
- Never include secrets, API keys, or parent-window access.
- Preserve useful parts of the current page when the user asks for an iteration.`

export const MOCK_GENERATED_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pulse — 专注工作台</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23cbff62'/%3E%3Cpath d='M18 34h18L28 46l4 2 16-20H30l8-10-4-2z' fill='%23111210'/%3E%3C/svg%3E" />
  <style>
    * { box-sizing: border-box; }
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
    body { margin: 0; min-height: 100vh; color: #f7f7f3; background: #0d0e0e; }
    button { font: inherit; }
    .shell { min-height: 100vh; display: grid; grid-template-columns: 220px 1fr; }
    aside { padding: 28px 18px; border-right: 1px solid #292a28; background: #121312; }
    .logo { display: flex; align-items: center; gap: 10px; padding: 0 10px 28px; font-weight: 750; }
    .logo i { width: 30px; height: 30px; display: grid; place-items: center; font-style: normal; color: #111; background: #cbff62; border-radius: 9px; }
    nav { display: grid; gap: 6px; }
    nav button { display: flex; align-items: center; gap: 10px; padding: 10px 12px; color: #898d86; text-align: left; background: transparent; border: 0; border-radius: 9px; cursor: pointer; }
    nav button.active, nav button:hover { color: #fff; background: #232522; }
    main { padding: 38px clamp(24px, 5vw, 68px); overflow: hidden; }
    header { display: flex; align-items: center; justify-content: space-between; gap: 18px; }
    .eyebrow { color: #858a81; font-size: 12px; text-transform: uppercase; letter-spacing: .12em; }
    h1 { margin: 7px 0 0; font-size: clamp(30px, 4vw, 48px); letter-spacing: -.05em; }
    .new { padding: 11px 16px; color: #10110f; font-weight: 700; background: #cbff62; border: 0; border-radius: 10px; cursor: pointer; }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 34px 0 18px; }
    .card { padding: 20px; background: #171817; border: 1px solid #2a2c29; border-radius: 16px; }
    .label { color: #858a81; font-size: 12px; }
    .value { margin-top: 12px; font-size: 32px; font-weight: 720; letter-spacing: -.04em; }
    .value small { color: #a3a79f; font-size: 13px; font-weight: 500; }
    .grid { display: grid; grid-template-columns: 1.45fr .8fr; gap: 18px; }
    .section-title { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    .section-title h2 { margin: 0; font-size: 17px; }
    .section-title span { color: #81857e; font-size: 12px; }
    .task { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; padding: 14px 0; border-top: 1px solid #292b28; }
    .check { width: 20px; height: 20px; border: 1px solid #555a51; border-radius: 6px; background: transparent; cursor: pointer; }
    .check.done { color: #10110f; background: #cbff62; border-color: #cbff62; }
    .task b, .task span { display: block; }
    .task b { margin-bottom: 4px; font-size: 14px; }
    .task span { color: #7f847b; font-size: 11px; }
    .tag { padding: 5px 8px; color: #b9ef54; font-size: 10px; background: #252d19; border-radius: 99px; }
    .focus { min-height: 310px; display: grid; place-items: center; text-align: center; background: radial-gradient(circle at 50% 30%, #263318, #171817 55%); }
    .ring { width: 142px; height: 142px; display: grid; place-items: center; border: 8px solid #343b2a; border-top-color: #cbff62; border-radius: 50%; transform: rotate(25deg); }
    .ring strong { font-size: 30px; transform: rotate(-25deg); }
    .focus p { margin: 18px 0 0; color: #91968c; font-size: 12px; }
    .focus button { margin-top: 15px; padding: 9px 15px; color: #eee; background: #2b2d29; border: 1px solid #41443e; border-radius: 9px; cursor: pointer; }
    @media (max-width: 780px) { .shell { grid-template-columns: 1fr; } aside { display: none; } main { padding: 24px 18px; } .stats, .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="shell">
    <aside><div class="logo"><i>↗</i> Pulse</div><nav><button class="active" onclick="selectNav(this)">◫ 今日概览</button><button onclick="selectNav(this)">✓ 我的任务</button><button onclick="selectNav(this)">◎ 专注记录</button><button onclick="selectNav(this)">⌁ 团队项目</button></nav></aside>
    <main>
      <header><div><div class="eyebrow">Monday · 12 August</div><h1>早上好，继续保持专注。</h1></div><button class="new" onclick="addTask()">＋ 新建任务</button></header>
      <section class="stats"><div class="card"><div class="label">今日任务</div><div class="value" id="taskCount">8 <small>项</small></div></div><div class="card"><div class="label">专注时长</div><div class="value">3.4 <small>小时</small></div></div><div class="card"><div class="label">本周完成率</div><div class="value">84<small>%</small></div></div></section>
      <div class="grid"><section class="card"><div class="section-title"><h2>接下来要做</h2><span>查看全部 →</span></div><div id="tasks"><div class="task"><button class="check" onclick="toggle(this)"></button><div><b>完成产品原型评审</b><span>LocalForge · 今天 11:30</span></div><em class="tag">高优先级</em></div><div class="task"><button class="check done" onclick="toggle(this)">✓</button><div><b>整理模型服务接口</b><span>API 接入 · 今天 14:00</span></div><em class="tag">已完成</em></div><div class="task"><button class="check" onclick="toggle(this)"></button><div><b>补充预览安全测试</b><span>工程质量 · 明天</span></div><em class="tag">计划中</em></div></div></section><section class="card focus"><div><div class="ring"><strong id="timer">25:00</strong></div><p>准备好开始一段不被打扰的工作了吗？</p><button onclick="startTimer(this)">开始专注</button></div></section></div>
    </main>
  </div>
  <script>
    function selectNav(button) { document.querySelectorAll('nav button').forEach(item => item.classList.remove('active')); button.classList.add('active'); }
    function toggle(button) { button.classList.toggle('done'); button.textContent = button.classList.contains('done') ? '✓' : ''; }
    function addTask() { const list = document.querySelector('#tasks'); const row = document.createElement('div'); row.className = 'task'; row.innerHTML = '<button class="check" onclick="toggle(this)"></button><div><b>新的创意任务</b><span>刚刚创建 · 今天</span></div><em class="tag">新任务</em>'; list.prepend(row); document.querySelector('#taskCount').innerHTML = (list.children.length + 5) + ' <small>项</small>'; }
    let running = false; function startTimer(button) { running = !running; button.textContent = running ? '暂停专注' : '继续专注'; }
  </script>
</body>
</html>`

async function streamMockResult(signal: AbortSignal | undefined, onToken: (token: string) => void) {
  let result = ''
  for (let index = 0; index < MOCK_GENERATED_HTML.length; index += 220) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const token = MOCK_GENERATED_HTML.slice(index, index + 220)
    result += token
    onToken(token)
    await new Promise((resolve) => window.setTimeout(resolve, 14))
  }
  return result
}

export async function streamProviderGeneration(options: {
  connection: ProviderConnection
  model: string
  instruction: string
  currentHtml: string
  signal?: AbortSignal
  onToken: (token: string) => void
}) {
  const { connection, model, instruction, currentHtml, signal, onToken } = options
  if (connection.id === 'mock') return streamMockResult(signal, onToken)

  const baseUrl = normalizeBaseUrl(connection.baseUrl)
  assertSafeBaseUrl(baseUrl)
  let response: Response
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${connection.apiKey}`,
        'Content-Type': 'application/json',
        ...(connection.id === 'openrouter'
          ? { 'HTTP-Referer': window.location.origin, 'X-Title': 'LocalForge' }
          : {}),
      },
      body: JSON.stringify({
        model,
        stream: true,
        temperature: 0.35,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `${instruction}\n\nCURRENT DOCUMENT TO CREATE OR IMPROVE:\n${currentHtml}` },
        ],
      }),
      signal,
    })
  } catch (error) {
    throw browserConnectionError('模型请求', error, connection.id === 'custom')
  }

  if (!response.ok) {
    let message = `请求失败（${response.status}）`
    try {
      const body = (await response.json()) as { error?: { message?: string } }
      message = body.error?.message || message
    } catch {
      // Keep the status-based message for non-JSON responses.
    }
    throw new Error(message)
  }
  if (!response.body) throw new Error('模型没有返回可读取的内容。')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let result = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const payload = trimmed.slice(5).trim()
      if (!payload || payload === '[DONE]') continue
      try {
        const chunk = JSON.parse(payload) as StreamChunk
        if (chunk.error?.message) throw new Error(chunk.error.message)
        const token = chunk.choices?.[0]?.delta?.content
        if (token) {
          result += token
          onToken(token)
        }
      } catch (error) {
        if (error instanceof SyntaxError) continue
        throw error
      }
    }
  }
  return result
}
