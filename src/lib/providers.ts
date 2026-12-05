import type { OpenRouterModel } from '../types'

export type ProviderId = 'openrouter' | 'openai' | 'deepseek' | 'custom'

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
  id: 'deepseek',
  name: PROVIDER_PRESETS.deepseek.name,
  baseUrl: PROVIDER_PRESETS.deepseek.baseUrl,
  apiKey: '',
  model: PROVIDER_PRESETS.deepseek.defaultModel,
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

export async function streamProviderGeneration(options: {
  connection: ProviderConnection
  model: string
  instruction: string
  currentHtml: string
  signal?: AbortSignal
  onToken: (token: string) => void
}) {
  const { connection, model, instruction, currentHtml, signal, onToken } = options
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
