import { useEffect, useMemo, useRef, useState } from 'react'
import { CodeViewer } from './components/CodeViewer'
import { Icon } from './components/Icon'
import { copyText, downloadHtml, extractFavicon, extractHtml, STARTER_HTML } from './lib/html'
import { prewarmHtmlFormat } from './lib/formatHtml'
import {
  completeOpenRouterLogin,
  startOpenRouterLogin,
} from './lib/openrouter'
import {
  clearConnection,
  DEFAULT_CONNECTION,
  fetchProviderModels,
  getStoredConnection,
  PROVIDER_PRESETS,
  storeConnection,
  streamProviderGeneration,
  validateProviderConnection,
} from './lib/providers'
import type { ProviderConnection, ProviderId } from './lib/providers'
import type { ChatMessage, OpenRouterModel, PreviewMode, WorkspaceTab } from './types'

const LEGACY_PROJECT_STORAGE_KEY = 'localforge.project.v1'
const LEGACY_MODEL_STORAGE_KEY = 'localforge.model'
const WORKSPACE_STORAGE_KEY = 'localforge.workspace.v1'

const SUGGESTIONS = [
  '做一个极简的摄影师作品集',
  '创建一页 SaaS 产品落地页',
  '设计一个有质感的咖啡品牌官网',
  '生成一个个人数据仪表盘',
]

const PREVIEW_MODES: Array<{ mode: PreviewMode; icon: 'desktop' | 'tablet' | 'mobile' | 'responsive'; label: string }> = [
  { mode: 'desktop', icon: 'desktop', label: '桌面预览' },
  { mode: 'tablet', icon: 'tablet', label: '平板预览' },
  { mode: 'mobile', icon: 'mobile', label: '手机预览' },
  { mode: 'responsive', icon: 'responsive', label: '自由尺寸预览' },
]

interface StoredProject {
  html?: string
  messages?: ChatMessage[]
}

interface LocalSession {
  id: string
  name: string
  icon: string
  html: string
  messages: ChatMessage[]
  prompt: string
  selectedModel: string
  activeTab: WorkspaceTab
  previewMode: PreviewMode
  responsiveSize: { width: number; height: number }
  createdAt: number
  updatedAt: number
}

interface LocalWorkspace {
  activeSessionId: string
  sessions: LocalSession[]
}

function createSession(name = '未命名项目', project: StoredProject = {}): LocalSession {
  const now = Date.now()
  const html = project.html || STARTER_HTML
  return {
    id: crypto.randomUUID(),
    name,
    icon: extractFavicon(html),
    html,
    messages: Array.isArray(project.messages) ? project.messages : [],
    prompt: '',
    selectedModel: localStorage.getItem(LEGACY_MODEL_STORAGE_KEY) || getStoredConnection().model,
    activeTab: 'preview',
    previewMode: 'desktop',
    responsiveSize: { width: 900, height: 640 },
    createdAt: now,
    updatedAt: now,
  }
}

function readWorkspace(): LocalWorkspace {
  try {
    const stored = JSON.parse(localStorage.getItem(WORKSPACE_STORAGE_KEY) || 'null') as LocalWorkspace | null
    if (stored && Array.isArray(stored.sessions) && stored.sessions.length > 0) {
      const sessions = stored.sessions.map((session, index) => {
        const fallback = createSession(index === 0 ? '未命名项目' : `未命名项目 ${index + 1}`)
        const validPreviewModes: PreviewMode[] = ['desktop', 'tablet', 'mobile', 'responsive']
        const html = typeof session.html === 'string' ? session.html : fallback.html
        return {
          ...fallback,
          ...session,
          id: typeof session.id === 'string' && session.id ? session.id : fallback.id,
          name: typeof session.name === 'string' && session.name ? session.name : fallback.name,
          icon: typeof session.icon === 'string' && session.icon ? session.icon : extractFavicon(html),
          html,
          messages: Array.isArray(session.messages) ? session.messages : [],
          prompt: typeof session.prompt === 'string' ? session.prompt : '',
          selectedModel: typeof session.selectedModel === 'string' && session.selectedModel
            ? session.selectedModel
            : fallback.selectedModel,
          activeTab: session.activeTab === 'code' ? 'code' as const : 'preview' as const,
          previewMode: validPreviewModes.includes(session.previewMode) ? session.previewMode : 'desktop',
          responsiveSize: session.responsiveSize && Number.isFinite(session.responsiveSize.width) && Number.isFinite(session.responsiveSize.height)
            ? session.responsiveSize
            : fallback.responsiveSize,
          createdAt: Number.isFinite(session.createdAt) ? session.createdAt : fallback.createdAt,
          updatedAt: Number.isFinite(session.updatedAt) ? session.updatedAt : fallback.updatedAt,
        }
      })
      const activeSessionId = sessions.some((session) => session.id === stored.activeSessionId)
        ? stored.activeSessionId
        : sessions[0].id
      return { activeSessionId, sessions }
    }
  } catch {
    // Invalid workspace data falls through to legacy migration.
  }

  let legacyProject: StoredProject = {}
  try {
    legacyProject = JSON.parse(localStorage.getItem(LEGACY_PROJECT_STORAGE_KEY) || '{}') as StoredProject
  } catch {
    // Keep a clean starter session when the legacy entry is invalid.
  }
  const migratedSession = createSession('未命名项目', legacyProject)
  return { activeSessionId: migratedSession.id, sessions: [migratedSession] }
}

function createUntitledName(sessions: LocalSession[]) {
  let index = sessions.length + 1
  let candidate = index === 1 ? '未命名项目' : `未命名项目 ${index}`
  const names = new Set(sessions.map((session) => session.name))
  while (names.has(candidate)) {
    index += 1
    candidate = `未命名项目 ${index}`
  }
  return candidate
}

function nameFromPrompt(prompt: string) {
  const compact = prompt.replace(/\s+/g, ' ').trim()
  return compact.length > 22 ? `${compact.slice(0, 22)}…` : compact
}

function formatSessionDate(timestamp: number) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)
}

function App() {
  const initialWorkspace = useMemo(readWorkspace, [])
  const initialSession = initialWorkspace.sessions.find((session) => session.id === initialWorkspace.activeSessionId) || initialWorkspace.sessions[0]!
  const [sessions, setSessions] = useState<LocalSession[]>(initialWorkspace.sessions)
  const [activeSessionId, setActiveSessionId] = useState(initialSession.id)
  const [html, setHtml] = useState(initialSession.html)
  const [messages, setMessages] = useState<ChatMessage[]>(initialSession.messages)
  const [prompt, setPrompt] = useState(initialSession.prompt)
  const [connection, setConnection] = useState<ProviderConnection>(getStoredConnection)
  const [draftProvider, setDraftProvider] = useState<ProviderId>('mock')
  const [manualKey, setManualKey] = useState('')
  const [customBaseUrl, setCustomBaseUrl] = useState('')
  const [customModel, setCustomModel] = useState('')
  const [models, setModels] = useState<OpenRouterModel[]>(PROVIDER_PRESETS.mock.models)
  const [selectedModel, setSelectedModel] = useState(initialSession.selectedModel)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialSession.activeTab)
  const [previewMode, setPreviewMode] = useState<PreviewMode>(initialSession.previewMode)
  const [responsiveSize, setResponsiveSize] = useState(initialSession.responsiveSize)
  const [previewKey, setPreviewKey] = useState(0)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generatedChars, setGeneratedChars] = useState(0)
  const [connectionOpen, setConnectionOpen] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const [isAuthenticating, setIsAuthenticating] = useState(false)
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false)
  const [toast, setToast] = useState('')
  const abortController = useRef<AbortController | null>(null)
  const messageEndRef = useRef<HTMLDivElement | null>(null)
  const previewFrameRef = useRef<HTMLDivElement | null>(null)
  const sessionMenuRef = useRef<HTMLDivElement | null>(null)
  const activeSessionIdRef = useRef(activeSessionId)
  const generationIdRef = useRef<string | null>(null)

  const connected = connection.id === 'mock' || Boolean(connection.apiKey)
  const activeModel = models.find((model) => model.id === selectedModel)
  const activeProvider = PROVIDER_PRESETS[connection.id]
  const activeSession = sessions.find((session) => session.id === activeSessionId) || sessions[0]!

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId
  }, [activeSessionId])

  useEffect(() => {
    setSessions((current) => current.map((session) => session.id === activeSessionId
      ? {
          ...session,
          html,
          messages,
          prompt,
          selectedModel,
          activeTab,
          previewMode,
          responsiveSize,
          updatedAt: Date.now(),
        }
      : session))
  }, [activeSessionId, activeTab, html, messages, previewMode, prompt, responsiveSize, selectedModel])

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify({ activeSessionId, sessions }))
    } catch {
      setToast('本地存储空间不足，最新状态可能无法保存')
    }
  }, [activeSessionId, sessions])

  useEffect(() => {
    const timer = window.setTimeout(() => prewarmHtmlFormat(html), 180)
    return () => window.clearTimeout(timer)
  }, [html])

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isGenerating])

  useEffect(() => {
    if (!sessionMenuOpen) return
    const closeMenu = (event: MouseEvent) => {
      if (!sessionMenuRef.current?.contains(event.target as Node)) setSessionMenuOpen(false)
    }
    document.addEventListener('mousedown', closeMenu)
    return () => document.removeEventListener('mousedown', closeMenu)
  }, [sessionMenuOpen])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    let active = true
    const fallback = PROVIDER_PRESETS[connection.id].models
    setModels(fallback)
    fetchProviderModels(connection)
      .then((result) => {
        if (!active || result.length === 0) return
        setModels(result)
        if (!result.some((model) => model.id === selectedModel)) {
          const nextModel = connection.model || result[0].id
          setSelectedModel(nextModel)
        }
      })
      .catch(() => {
        // The fallback list keeps the app usable if the model catalog is unavailable.
      })
    return () => {
      active = false
    }
  }, [connection, selectedModel])

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('code')) return
    setIsAuthenticating(true)
    setConnectionOpen(true)
    completeOpenRouterLogin()
      .then((key) => {
        if (!key) return
        const nextConnection: ProviderConnection = {
          id: 'openrouter',
          name: PROVIDER_PRESETS.openrouter.name,
          baseUrl: PROVIDER_PRESETS.openrouter.baseUrl,
          apiKey: key,
          model: PROVIDER_PRESETS.openrouter.defaultModel,
        }
        storeConnection(nextConnection)
        setConnection(nextConnection)
        setSelectedModel(nextConnection.model)
        setConnectionOpen(false)
        setToast('OpenRouter 已连接')
      })
      .catch((error: unknown) => {
        setConnectionError(error instanceof Error ? error.message : '登录失败，请重试。')
      })
      .finally(() => setIsAuthenticating(false))
  }, [])

  async function handleGenerate(instruction = prompt) {
    const value = instruction.trim()
    if (!value || isGenerating) return
    if (!connected) {
      setConnectionOpen(true)
      return
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: value,
      createdAt: Date.now(),
      status: 'done',
    }
    const assistantId = crypto.randomUUID()
    const generationSessionId = activeSessionId
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '正在理解需求并构建页面…',
      createdAt: Date.now(),
      status: 'streaming',
    }

    setMessages((current) => [...current, userMessage, assistantMessage])
    if (messages.length === 0 && activeSession.name.startsWith('未命名项目')) {
      setSessions((current) => current.map((session) => session.id === generationSessionId
        ? { ...session, name: nameFromPrompt(value), updatedAt: Date.now() }
        : session))
    }
    setPrompt('')
    setActiveTab('preview')
    setIsGenerating(true)
    setGeneratedChars(0)
    setConnectionError('')
    const controller = new AbortController()
    abortController.current = controller
    generationIdRef.current = assistantId

    try {
      const result = await streamProviderGeneration({
        connection,
        model: selectedModel,
        instruction: value,
        currentHtml: html,
        signal: controller.signal,
        onToken: (token) => {
          if (generationIdRef.current === assistantId) {
            setGeneratedChars((count) => count + token.length)
          }
        },
      })
      if (generationIdRef.current !== assistantId || activeSessionIdRef.current !== generationSessionId) return
      const nextHtml = extractHtml(result)
      const nextIcon = extractFavicon(nextHtml)
      setHtml(nextHtml)
      setSessions((current) => current.map((session) => session.id === generationSessionId
        ? { ...session, icon: nextIcon, updatedAt: Date.now() }
        : session))
      setPreviewKey((key) => key + 1)
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                content: connection.id === 'mock'
                  ? 'Mock 应用已生成。开发调试阶段，无论输入什么都会返回同一个示例应用。'
                  : '页面已更新。你可以直接预览，也可以继续描述想调整的内容。',
                status: 'done',
              }
            : message,
        ),
      )
    } catch (error) {
      if (generationIdRef.current !== assistantId || activeSessionIdRef.current !== generationSessionId) return
      const aborted = error instanceof DOMException && error.name === 'AbortError'
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                content: aborted
                  ? '已停止本次生成，当前页面保持不变。'
                  : `生成失败：${error instanceof Error ? error.message : '未知错误'}`,
                status: aborted ? 'done' : 'error',
              }
            : message,
        ),
      )
    } finally {
      if (generationIdRef.current === assistantId) {
        setIsGenerating(false)
        setGeneratedChars(0)
        abortController.current = null
        generationIdRef.current = null
      }
    }
  }

  async function handleProviderConnect() {
    const key = manualKey.trim()
    const preset = PROVIDER_PRESETS[draftProvider]
    const nextConnection: ProviderConnection = draftProvider === 'mock'
      ? DEFAULT_CONNECTION
      : {
          id: draftProvider,
          name: preset.name,
          baseUrl: draftProvider === 'custom' ? customBaseUrl.trim() : preset.baseUrl,
          apiKey: key,
          model: draftProvider === 'custom' ? customModel.trim() : preset.defaultModel,
        }
    setIsAuthenticating(true)
    setConnectionError('')
    try {
      const providerModels = await validateProviderConnection(nextConnection)
      storeConnection(nextConnection)
      setConnection(nextConnection)
      setModels(providerModels.length > 0 ? providerModels : preset.models)
      setSelectedModel(nextConnection.model)
      setManualKey('')
      setConnectionOpen(false)
      setToast(`${preset.name} 已连接`)
    } catch (error) {
      setConnectionError(error instanceof Error ? error.message : '模型服务连接失败。')
    } finally {
      setIsAuthenticating(false)
    }
  }

  function handleDisconnect() {
    clearConnection()
    storeConnection(DEFAULT_CONNECTION)
    setConnection(DEFAULT_CONNECTION)
    setDraftProvider('mock')
    setModels(PROVIDER_PRESETS.mock.models)
    setSelectedModel(PROVIDER_PRESETS.mock.defaultModel)
    setConnectionOpen(false)
    setToast('已切回 Mock 调试模式')
  }

  function chooseDraftProvider(providerId: ProviderId) {
    const preset = PROVIDER_PRESETS[providerId]
    setDraftProvider(providerId)
    setManualKey('')
    setCustomBaseUrl(providerId === 'custom' ? customBaseUrl : preset.baseUrl)
    setCustomModel(providerId === 'custom' ? customModel : preset.defaultModel)
    setConnectionError('')
  }

  function stopGenerationForSessionChange() {
    if (!isGenerating) return messages
    generationIdRef.current = null
    abortController.current?.abort()
    abortController.current = null
    setIsGenerating(false)
    setGeneratedChars(0)
    return messages.map((message) => message.status === 'streaming'
      ? { ...message, content: '已因切换会话停止本次生成，当前页面保持不变。', status: 'done' as const }
      : message)
  }

  function snapshotCurrentSession(nextMessages = messages): LocalSession {
    return {
      ...activeSession,
      html,
      messages: nextMessages,
      prompt,
      selectedModel,
      activeTab,
      previewMode,
      responsiveSize,
      updatedAt: Date.now(),
    }
  }

  function openSession(session: LocalSession) {
    if (session.id === activeSessionId) {
      setSessionMenuOpen(false)
      return
    }
    const nextMessages = stopGenerationForSessionChange()
    const snapshot = snapshotCurrentSession(nextMessages)
    setSessions((current) => current.map((item) => item.id === snapshot.id ? snapshot : item))
    setActiveSessionId(session.id)
    setHtml(session.html)
    setMessages(session.messages)
    setPrompt(session.prompt)
    setSelectedModel(session.selectedModel)
    setActiveTab(session.activeTab)
    setPreviewMode(session.previewMode)
    setResponsiveSize(session.responsiveSize)
    setPreviewKey((key) => key + 1)
    setSessionMenuOpen(false)
  }

  function handleNewProject() {
    const nextMessages = stopGenerationForSessionChange()
    const snapshot = snapshotCurrentSession(nextMessages)
    const nextSession = {
      ...createSession(createUntitledName(sessions)),
      selectedModel,
    }
    setSessions((current) => [
      ...current.map((session) => session.id === snapshot.id ? snapshot : session),
      nextSession,
    ])
    setActiveSessionId(nextSession.id)
    setHtml(nextSession.html)
    setMessages(nextSession.messages)
    setPrompt(nextSession.prompt)
    setSelectedModel(nextSession.selectedModel)
    setActiveTab(nextSession.activeTab)
    setPreviewMode(nextSession.previewMode)
    setResponsiveSize(nextSession.responsiveSize)
    setPreviewKey((key) => key + 1)
    setSessionMenuOpen(false)
    setToast('已新建本地会话')
  }

  async function handleCopy() {
    await copyText(html)
    setToast('HTML 已复制')
  }

  function handleOpenPreview() {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener,noreferrer')
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  function handlePreviewModeChange(mode: PreviewMode) {
    if (mode === 'responsive' && previewMode !== 'responsive') {
      const frame = previewFrameRef.current?.getBoundingClientRect()
      if (frame) {
        setResponsiveSize({
          width: Math.max(320, Math.round(frame.width)),
          height: Math.max(280, Math.round(frame.height)),
        })
      }
    }
    setPreviewMode(mode)
  }

  function startPreviewResize(event: React.PointerEvent<HTMLButtonElement>, axis: 'x' | 'y' | 'both') {
    event.preventDefault()
    const handle = event.currentTarget
    const pointerId = event.pointerId
    const frame = previewFrameRef.current
    const stage = frame?.closest('.canvas-stage')
    if (!frame || !stage) return

    const frameRect = frame.getBoundingClientRect()
    const stageRect = stage.getBoundingClientRect()
    const startX = event.clientX
    const startY = event.clientY
    const startWidth = frameRect.width
    const startHeight = frameRect.height
    const maxWidth = Math.max(320, stageRect.width - 32)
    const maxHeight = Math.max(280, stageRect.height - 32)
    let cleaned = false

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return
      setResponsiveSize({
        width: axis === 'y'
          ? Math.round(startWidth)
          : Math.round(Math.min(maxWidth, Math.max(320, startWidth + moveEvent.clientX - startX))),
        height: axis === 'x'
          ? Math.round(startHeight)
          : Math.round(Math.min(maxHeight, Math.max(280, startHeight + moveEvent.clientY - startY))),
      })
    }
    const cleanupResize = () => {
      if (cleaned) return
      cleaned = true
      handle.removeEventListener('pointermove', handlePointerMove)
      handle.removeEventListener('pointerup', cleanupResize)
      handle.removeEventListener('pointercancel', cleanupResize)
      handle.removeEventListener('lostpointercapture', cleanupResize)
      window.removeEventListener('blur', cleanupResize)
      if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
      document.body.classList.remove('is-resizing-preview')
    }

    document.body.classList.add('is-resizing-preview')
    handle.setPointerCapture(pointerId)
    handle.addEventListener('pointermove', handlePointerMove)
    handle.addEventListener('pointerup', cleanupResize, { once: true })
    handle.addEventListener('pointercancel', cleanupResize, { once: true })
    handle.addEventListener('lostpointercapture', cleanupResize, { once: true })
    window.addEventListener('blur', cleanupResize, { once: true })
  }

  return (
    <div className="app-shell">
      <aside className="side-rail" aria-label="应用导航">
        <button className="brand-mark" aria-label="LocalForge 首页">
          <Icon name="logo" />
        </button>
        <nav className="rail-actions">
          <div className="rail-session-list" aria-label="本地会话列表">
            {sessions.map((session, index) => (
              <button
                key={session.id}
                className={`rail-button rail-session-button ${session.id === activeSessionId ? 'is-active' : ''}`}
                aria-label={`切换到会话：${session.name}`}
                aria-current={session.id === activeSessionId ? 'page' : undefined}
                title={session.name}
                onClick={() => openSession(session)}
              >
                {session.icon
                  ? <img className="rail-project-icon" src={session.icon} alt="" />
                  : <Icon name="sparkles" />}
                <span className="rail-session-index">{index + 1}</span>
              </button>
            ))}
          </div>
          <button className="rail-button" aria-label="新建项目" onClick={handleNewProject}>
            <Icon name="plus" />
          </button>
        </nav>
        <div className="rail-bottom">
          <button className="rail-button" aria-label="连接设置" onClick={() => setConnectionOpen(true)}>
            <Icon name="settings" />
            <span className={`status-dot ${connected ? 'is-online' : ''}`} />
          </button>
          <div className="avatar">L</div>
        </div>
      </aside>

      <main className="workspace">
        <section className="chat-panel">
          <header className="chat-header">
            <div className="session-switcher" ref={sessionMenuRef}>
              <button
                className="session-title-button"
                aria-expanded={sessionMenuOpen}
                aria-haspopup="menu"
                onClick={() => setSessionMenuOpen((open) => !open)}
              >
                <span>
                  <span className="project-kicker">LOCAL SESSION</span>
                  <strong>{activeSession.name}</strong>
                </span>
                <Icon name="chevron" />
              </button>
              {sessionMenuOpen && (
                <div className="session-menu" role="menu" aria-label="本地会话">
                  <div className="session-menu-heading">
                    <span>本地会话</span>
                    <button onClick={handleNewProject}><Icon name="plus" />新建</button>
                  </div>
                  <div className="session-list">
                    {[...sessions]
                      .sort((a, b) => b.updatedAt - a.updatedAt)
                      .map((session) => (
                        <button
                          key={session.id}
                          role="menuitem"
                          className={session.id === activeSessionId ? 'is-active' : ''}
                          onClick={() => openSession(session)}
                        >
                          <span className="session-list-icon">
                            {session.icon
                              ? <img src={session.icon} alt="" />
                              : <Icon name="sparkles" />}
                          </span>
                          <span className="session-list-copy">
                            <strong>{session.name}</strong>
                            <small>{session.messages.length} 条消息 · {formatSessionDate(session.updatedAt)}</small>
                          </span>
                          {session.id === activeSessionId && <span className="session-current-dot" />}
                        </button>
                      ))}
                  </div>
                  <p>页面、对话和预览状态仅保存在当前浏览器</p>
                </div>
              )}
            </div>
            <button className="icon-button" aria-label="查看本地会话" onClick={() => setSessionMenuOpen((open) => !open)}>
              <Icon name="more" />
            </button>
          </header>

          <div className={`conversation ${messages.length === 0 ? 'is-empty' : ''}`}>
            {messages.length === 0 ? (
              <div className="welcome-state">
                <div className="welcome-orbit">
                  <Icon name="sparkles" />
                </div>
                <h2>今天想创造什么？</h2>
                <p>描述一个网页，我会为你编写、调整，并在右侧即时预览。</p>
                <div className="suggestion-list">
                  {SUGGESTIONS.map((suggestion) => (
                    <button key={suggestion} onClick={() => setPrompt(suggestion)}>
                      <span>{suggestion}</span>
                      <Icon name="chevron" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="message-list">
                {messages.map((message) => (
                  <article key={message.id} className={`message message-${message.role} ${message.status === 'error' ? 'is-error' : ''}`}>
                    {message.role === 'assistant' && (
                      <div className="message-avatar"><Icon name="sparkles" /></div>
                    )}
                    <div className="message-body">
                      <span className="message-author">{message.role === 'user' ? '你' : 'LocalForge'}</span>
                      <p>{message.content}</p>
                      {message.status === 'streaming' && (
                        <div className="generation-progress">
                          <span /><span /><span />
                          {generatedChars > 0 && <em>{generatedChars.toLocaleString()} 字符</em>}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
                <div ref={messageEndRef} />
              </div>
            )}
          </div>

          <div className="composer-wrap">
            {connection.id === 'mock' && (
              <button className="connect-notice mock-notice" onClick={() => setConnectionOpen(true)}>
                <span><Icon name="sparkles" />Mock 调试模式：所有输入返回同一个示例应用</span>
                <Icon name="chevron" />
              </button>
            )}
            {!connected && (
              <button className="connect-notice" onClick={() => setConnectionOpen(true)}>
                <span><Icon name="key" />连接模型后开始生成</span>
                <Icon name="chevron" />
              </button>
            )}
            <div className={`composer ${isGenerating ? 'is-generating' : ''}`}>
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void handleGenerate()
                  }
                }}
                placeholder="描述你想创建或修改的内容…"
                rows={3}
                disabled={isGenerating}
              />
              <div className="composer-footer">
                <button className="model-pill" onClick={() => setConnectionOpen(true)} title={selectedModel}>
                  <span className={`provider-glyph ${connected ? 'is-connected' : ''}`}>{activeProvider.name.slice(0, 1)}</span>
                  <span>{activeModel?.name || selectedModel.split('/').pop()}</span>
                  <Icon name="chevron" />
                </button>
                {isGenerating ? (
                  <button className="send-button stop-button" aria-label="停止生成" onClick={() => abortController.current?.abort()}>
                    <Icon name="stop" />
                  </button>
                ) : (
                  <button className="send-button" aria-label="发送需求" disabled={!prompt.trim()} onClick={() => void handleGenerate()}>
                    <Icon name="send" />
                  </button>
                )}
              </div>
            </div>
            <p className="composer-caption">AI 可能会犯错，请在使用前检查生成内容。</p>
          </div>
        </section>

        <section className="canvas-panel">
          <header className="canvas-toolbar">
            <div className="tab-switcher" role="tablist" aria-label="工作区视图">
              <button className={activeTab === 'preview' ? 'is-active' : ''} onClick={() => setActiveTab('preview')}>预览</button>
              <button className={activeTab === 'code' ? 'is-active' : ''} onClick={() => setActiveTab('code')}>代码</button>
            </div>

            <div className="toolbar-center">
              {PREVIEW_MODES.map(({ mode, icon, label }) => (
                <button key={mode} className={`icon-button compact ${previewMode === mode ? 'is-active' : ''}`} aria-label={label} title={label} onClick={() => handlePreviewModeChange(mode)}>
                  <Icon name={icon} />
                </button>
              ))}
              {previewMode === 'responsive' && <span className="viewport-size-label">{responsiveSize.width} × {responsiveSize.height}</span>}
            </div>

            <div className="toolbar-actions">
              <button className="icon-button compact" aria-label="刷新预览" onClick={() => setPreviewKey((key) => key + 1)}>
                <Icon name="refresh" />
              </button>
              <button className="icon-button compact" aria-label="复制代码" onClick={() => void handleCopy()}>
                <Icon name="copy" />
              </button>
              <button className="secondary-button" onClick={() => downloadHtml(html)}>
                <Icon name="download" /> 下载
              </button>
              <button className="primary-button" onClick={handleOpenPreview}>
                本地打开 <Icon name="external" />
              </button>
            </div>
          </header>

          <div className={`canvas-stage mode-${previewMode} ${activeTab === 'code' ? 'show-code' : ''}`}>
            <div className="workspace-pane preview-pane" hidden={activeTab !== 'preview'}>
              <div
                ref={previewFrameRef}
                className="preview-frame-wrap"
                style={previewMode === 'responsive' ? { width: responsiveSize.width, height: responsiveSize.height } : undefined}
              >
                <div className="browser-chrome">
                  <span className="browser-dots"><i /><i /><i /></span>
                  <span className="address-bar">localhost / preview</span>
                  <button aria-label="在新标签页打开" onClick={handleOpenPreview}><Icon name="external" /></button>
                </div>
                <iframe
                  key={previewKey}
                  title="生成网页本地预览"
                  srcDoc={html}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups"
                />
                {isGenerating && (
                  <div className="building-overlay">
                    <div className="build-card">
                      <div className="build-icon"><Icon name="sparkles" /></div>
                      <div><strong>正在构建页面</strong><span>模型正在编写 HTML、CSS 与交互</span></div>
                    </div>
                  </div>
                )}
                {previewMode === 'responsive' && (
                  <>
                    <button className="resize-handle resize-handle-right" aria-label="拖拽调整预览宽度" onPointerDown={(event) => startPreviewResize(event, 'x')} />
                    <button className="resize-handle resize-handle-bottom" aria-label="拖拽调整预览高度" onPointerDown={(event) => startPreviewResize(event, 'y')} />
                    <button className="resize-handle resize-handle-corner" aria-label="拖拽调整预览宽高" onPointerDown={(event) => startPreviewResize(event, 'both')} />
                  </>
                )}
              </div>
            </div>
            <div className="workspace-pane code-pane" hidden={activeTab !== 'code'}>
              <CodeViewer key={html} code={html} />
            </div>
          </div>
        </section>
      </main>

      {connectionOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isAuthenticating) setConnectionOpen(false)
        }}>
          <section className="connection-modal" role="dialog" aria-modal="true" aria-labelledby="connection-title">
            <button className="modal-close" aria-label="关闭" disabled={isAuthenticating} onClick={() => setConnectionOpen(false)}><Icon name="x" /></button>
            <div className="modal-heading">
              <span className="modal-icon"><Icon name="atom" /></span>
              <div>
                <p>MODEL CONNECTION</p>
                <h2 id="connection-title">连接你的模型</h2>
              </div>
            </div>
            <p className="modal-description">模型请求会从浏览器直接发送给服务商。密钥只保存在当前标签页，关闭标签页后自动清除。</p>

            <div className="provider-grid" aria-label="选择模型服务商">
              {Object.values(PROVIDER_PRESETS).map((provider) => (
                <button
                  key={provider.id}
                  className={`provider-option ${draftProvider === provider.id ? 'is-active' : ''}`}
                  onClick={() => chooseDraftProvider(provider.id)}
                >
                  <span className={`provider-logo provider-logo-${provider.id}`}>
                    {provider.id === 'openrouter'
                      ? <img src="https://openrouter.ai/brand/logos/transparent/glyph/svg/glyph-ink.svg" alt="" />
                      : provider.id === 'custom' ? '&lt;/&gt;' : provider.name.slice(0, 1)}
                  </span>
                  <span className="provider-option-copy"><strong>{provider.name}</strong><span>{provider.description}</span></span>
                  {provider.id === 'mock' && <em>开发默认</em>}
                </button>
              ))}
            </div>

            <div className="provider-config">
              <div className="provider-config-heading">
                <div><strong>{PROVIDER_PRESETS[draftProvider].name}</strong><span>{PROVIDER_PRESETS[draftProvider].description}</span></div>
                {connection.id === draftProvider && <span className="active-provider-badge"><i />当前使用</span>}
              </div>

              {draftProvider === 'custom' && (
                <div className="cors-notice">
                  <Icon name="external" />
                  <p><strong>需要支持浏览器跨域调用</strong><span>该 API 必须允许 CORS，以及 Authorization、Content-Type 请求头；否则即使 Secret Key 正确也无法连接。</span></p>
                </div>
              )}

              {draftProvider === 'custom' && (
                <>
                  <label className="config-field">
                    <span>Base URL</span>
                    <input value={customBaseUrl} onChange={(event) => setCustomBaseUrl(event.target.value)} placeholder="https://api.example.com/v1" autoComplete="url" />
                  </label>
                  <label className="config-field">
                    <span>模型名</span>
                    <input value={customModel} onChange={(event) => setCustomModel(event.target.value)} placeholder="例如 gpt-4.1-mini" autoComplete="off" />
                  </label>
                </>
              )}

              {draftProvider === 'openrouter' && (
                <>
                  <button className="oauth-button" disabled={isAuthenticating} onClick={() => void startOpenRouterLogin()}>
                    {isAuthenticating ? '正在完成连接…' : '使用 OpenRouter 登录'}
                    {!isAuthenticating && <Icon name="external" />}
                  </button>
                  <div className="divider"><span>或使用 API Key</span></div>
                </>
              )}

              {draftProvider !== 'mock' && (
                <label className="config-field">
                  <span>Secret Key</span>
                  <div className="key-input-row">
                    <Icon name="key" />
                    <input
                      type="password"
                      value={manualKey}
                      onChange={(event) => setManualKey(event.target.value)}
                      onKeyDown={(event) => { if (event.key === 'Enter') void handleProviderConnect() }}
                      placeholder={draftProvider === 'openrouter' ? 'sk-or-v1-…' : '只在当前标签页保存'}
                      autoComplete="off"
                    />
                  </div>
                </label>
              )}

              <div className="provider-config-actions">
                {connection.id !== 'mock' && connection.id === draftProvider && <button className="disconnect-button" onClick={handleDisconnect}>断开并切回 Mock</button>}
                <button className="connect-button" disabled={isAuthenticating} onClick={() => void handleProviderConnect()}>
                  {isAuthenticating ? '正在验证…' : draftProvider === 'mock' ? '使用 Mock 调试' : `连接 ${PROVIDER_PRESETS[draftProvider].name}`}
                </button>
              </div>
            </div>

            <label className="model-field">
              <span>生成模型</span>
              <select value={selectedModel} onChange={(event) => setSelectedModel(event.target.value)}>
                {!models.some((model) => model.id === selectedModel) && <option value={selectedModel}>{selectedModel}</option>}
                {models.map((model) => <option key={model.id} value={model.id}>{model.name} · {model.id}</option>)}
              </select>
            </label>

            {connectionError && <div className="connection-error">{connectionError}</div>}
            <p className="privacy-note"><Icon name="key" /> Secret Key 不会写入项目文件、对话记录或 localStorage。</p>
          </section>
        </div>
      )}

      {toast && <div className="toast"><Icon name="check" />{toast}</div>}
    </div>
  )
}

export default App
