export type ChatRole = 'user' | 'assistant' | 'system'

export type ChatMessage = {
  role: Exclude<ChatRole, 'system'>
  content: string
}

export type ChatCompletionMessage = { role: ChatRole; content: string }

export type ChatDebugEntry = {
  kind: 'llm'
  method: string
  url: string
  requestBody: unknown
  status?: number
  ok: boolean
  durationMs: number
  responseSummary?: string
  errorMessage?: string
}
