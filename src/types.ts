export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  createdAt: number
  status?: 'done' | 'streaming' | 'error'
}

export interface OpenRouterModel {
  id: string
  name: string
  context_length?: number
  description?: string
  pricing?: {
    prompt?: string
    completion?: string
  }
}

export type PreviewMode = 'desktop' | 'tablet' | 'mobile' | 'responsive'

export type WorkspaceTab = 'preview' | 'code'
