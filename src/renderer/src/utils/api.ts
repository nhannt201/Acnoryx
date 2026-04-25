// Barrel re-export — all logic moved to modelDiscovery.ts and chatStreaming.ts
export {
  getDefaultUrl,
  checkProvider,
  fetchModels,
  fetchModelCapabilities,
  checkModelToolSupport,
  fetchModelContextWindow
} from './modelDiscovery'
export type { ModelInfo, ModelCapabilities } from './modelDiscovery'

export {
  sendChatMessage,
  sendLLMRequest,
  detectConversationMode,
  generateChatTitle
} from './chatStreaming'
