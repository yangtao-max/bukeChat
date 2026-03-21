/** 服务商预设：默认 Base 与常见模型 ID（用户可改） */

export type ChatModelOption = { id: string; label: string }

export type ChatProviderPreset = {
  id: string
  label: string
  defaultBase: string
  models: ChatModelOption[]
  docUrl?: string
}

export type TtsProviderPreset = {
  id: string
  label: string
  defaultBase: string
  defaultModel: string
  mode: 'mimo-tts' | 'openai'
  models?: ChatModelOption[]
  defaultVoice?: string
}

export const CHAT_PRESETS: ChatProviderPreset[] = [
  {
    id: 'volcano-coding',
    label: '火山方舟 Coding Plan',
    defaultBase: 'https://ark.cn-beijing.volces.com/api/coding/v3',
    models: [
      { id: 'ark-code-latest', label: 'ark-code-latest' },
      { id: 'doubao-seed-2.0-code', label: 'doubao-seed-2.0-code' },
      { id: 'doubao-seed-2.0-pro', label: 'doubao-seed-2.0-pro' },
      { id: 'deepseek-v3.2', label: 'deepseek-v3.2' },
      { id: 'glm-4.7', label: 'glm-4.7' },
      { id: 'kimi-k2.5', label: 'kimi-k2.5' },
    ],
    docUrl: 'https://www.volcengine.com/docs/82379',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    defaultBase: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gpt-4o', label: 'gpt-4o' },
      { id: 'gpt-4-turbo', label: 'gpt-4-turbo' },
      { id: 'o1-mini', label: 'o1-mini' },
    ],
    docUrl: 'https://platform.openai.com/docs',
  },
  {
    id: 'azure-openai',
    label: 'Azure OpenAI（请改资源名）',
    defaultBase: 'https://YOUR_RESOURCE.openai.azure.com/openai/deployments/YOUR_DEPLOYMENT',
    models: [{ id: 'gpt-4o', label: '与部署名一致' }],
    docUrl: 'https://learn.microsoft.com/azure/ai-services/openai/',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    defaultBase: 'https://api.deepseek.com/v1',
    models: [
      { id: 'deepseek-chat', label: 'deepseek-chat' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner' },
    ],
    docUrl: 'https://api-docs.deepseek.com',
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    defaultBase: 'https://open.bigmodel.cn/api/paas/v4',
    models: [
      { id: 'glm-4-flash', label: 'glm-4-flash' },
      { id: 'glm-4-plus', label: 'glm-4-plus' },
      { id: 'glm-4-air', label: 'glm-4-air' },
    ],
    docUrl: 'https://open.bigmodel.cn/dev/api',
  },
  {
    id: 'moonshot',
    label: 'Moonshot（Kimi）',
    defaultBase: 'https://api.moonshot.cn/v1',
    models: [
      { id: 'moonshot-v1-8k', label: 'moonshot-v1-8k' },
      { id: 'moonshot-v1-32k', label: 'moonshot-v1-32k' },
      { id: 'moonshot-v1-128k', label: 'moonshot-v1-128k' },
    ],
    docUrl: 'https://platform.moonshot.cn/docs',
  },
  {
    id: 'qwen',
    label: '通义千问（DashScope 兼容模式）',
    defaultBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: [
      { id: 'qwen-turbo', label: 'qwen-turbo' },
      { id: 'qwen-plus', label: 'qwen-plus' },
      { id: 'qwen-max', label: 'qwen-max' },
    ],
    docUrl: 'https://help.aliyun.com/zh/dashscope/',
  },
  {
    id: 'baidu-qianfan',
    label: '百度千帆（需按文档拼 Base）',
    defaultBase: 'https://qianfan.baidubce.com/v2',
    models: [{ id: 'ernie-4.0-8k', label: 'ernie-4.0-8k' }],
    docUrl: 'https://cloud.baidu.com/doc/QIANFAN/s/',
  },
  {
    id: 'ollama',
    label: 'Ollama（本地）',
    defaultBase: 'http://127.0.0.1:11434/v1',
    models: [
      { id: 'llama3.2', label: 'llama3.2' },
      { id: 'qwen2.5', label: 'qwen2.5' },
      { id: 'deepseek-r1', label: 'deepseek-r1' },
      { id: 'mistral', label: 'mistral' },
    ],
    docUrl: 'https://github.com/ollama/ollama/blob/main/docs/openai.md',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio（本地）',
    defaultBase: 'http://127.0.0.1:1234/v1',
    models: [{ id: 'local-model', label: '与 LM Studio 加载的模型 ID 一致' }],
    docUrl: 'https://lmstudio.ai/docs',
  },
  {
    id: 'custom',
    label: '自定义',
    defaultBase: '',
    models: [],
  },
]

export const TTS_PRESETS: TtsProviderPreset[] = [
  {
    id: 'mimo',
    label: '小米 MiMo',
    defaultBase: 'https://api.xiaomimimo.com/v1',
    defaultModel: 'mimo-v2-tts',
    mode: 'mimo-tts',
    models: [{ id: 'mimo-v2-tts', label: 'mimo-v2-tts' }],
  },
  {
    id: 'openai-speech',
    label: 'OpenAI Speech',
    defaultBase: 'https://api.openai.com/v1',
    defaultModel: 'tts-1',
    mode: 'openai',
    models: [
      { id: 'tts-1', label: 'tts-1' },
      { id: 'tts-1-hd', label: 'tts-1-hd' },
    ],
    defaultVoice: 'nova',
  },
  {
    id: 'custom-tts',
    label: '自定义（OpenAI 式 /audio/speech）',
    defaultBase: '',
    defaultModel: 'tts-1',
    mode: 'openai',
    models: [
      { id: 'tts-1', label: 'tts-1' },
      { id: 'tts-1-hd', label: 'tts-1-hd' },
    ],
    defaultVoice: 'alloy',
  },
]

export const SPEECH_LANG_PRESETS: { code: string; label: string }[] = [
  { code: 'zh-CN', label: '中文（简体）' },
  { code: 'zh-TW', label: '中文（繁体）' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'ja-JP', label: '日本語' },
  { code: 'ko-KR', label: '한국어' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'de-DE', label: 'Deutsch' },
]

export function findChatPreset(id: string): ChatProviderPreset | undefined {
  return CHAT_PRESETS.find((p) => p.id === id)
}

export function findTtsPreset(id: string): TtsProviderPreset | undefined {
  return TTS_PRESETS.find((p) => p.id === id)
}
