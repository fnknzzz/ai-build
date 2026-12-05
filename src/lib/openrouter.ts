const OPENROUTER_URL = 'https://openrouter.ai'
const API_URL = `${OPENROUTER_URL}/api/v1`
const VERIFIER_STORAGE_NAME = 'localforge.openrouter.verifier'

interface ExchangeResponse {
  key?: string
  error?: { message?: string }
}

function base64UrlEncode(bytes: Uint8Array) {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function createVerifier() {
  const bytes = crypto.getRandomValues(new Uint8Array(64))
  return base64UrlEncode(bytes)
}

async function createChallenge(verifier: string) {
  const input = new TextEncoder().encode(verifier)
  const digest = await crypto.subtle.digest('SHA-256', input)
  return base64UrlEncode(new Uint8Array(digest))
}

export async function startOpenRouterLogin() {
  const verifier = createVerifier()
  const challenge = await createChallenge(verifier)
  const callbackUrl = `${window.location.origin}${window.location.pathname}`

  sessionStorage.setItem(VERIFIER_STORAGE_NAME, verifier)

  const url = new URL(`${OPENROUTER_URL}/auth`)
  url.searchParams.set('callback_url', callbackUrl)
  url.searchParams.set('code_challenge', challenge)
  url.searchParams.set('code_challenge_method', 'S256')
  window.location.assign(url)
}

export async function completeOpenRouterLogin() {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  if (!code) return null

  const verifier = sessionStorage.getItem(VERIFIER_STORAGE_NAME)
  if (!verifier) throw new Error('登录校验信息已失效，请重新连接 OpenRouter。')

  const response = await fetch(`${API_URL}/auth/keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: verifier,
      code_challenge_method: 'S256',
    }),
  })
  const data = (await response.json()) as ExchangeResponse
  if (!response.ok || !data.key) {
    throw new Error(data.error?.message || 'OpenRouter 登录凭证交换失败。')
  }

  sessionStorage.removeItem(VERIFIER_STORAGE_NAME)
  window.history.replaceState({}, document.title, window.location.pathname)
  return data.key
}
