import type { Meta } from '@storybook/react'
import { ChatTimeline } from './ChatTimeline'

const meta: Meta = {
  title: 'Organisms/ChatTimeline',
  component: ChatTimeline,
  parameters: { layout: 'centered' },
  args: { language: 'en' as any }
}

export default meta

const session = {
  summary: { id: 's-1', title: 'Test session', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'active' as any, rootPath: '/workspace' },
  settingsSnapshot: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama' as any, baseUrl: '', modelId: '' } },
  history: [
    { id: 'm-1', role: 'user', content: 'Can you audit the MCP servers and check if they work?', timestamp: new Date(Date.now() - 3600000).toISOString(), attachments: [], language: 'en' as any },
    { id: 'm-2', role: 'assistant', content: 'I will test each MCP server via command line and network requests to verify functionality.', timestamp: new Date(Date.now() - 3500000).toISOString(), attachments: [], language: 'en' as any }
  ],
  todos: [],
  attachments: [],
  folderImports: []
}

const steps = [
  { id: 'st-1', workerId: 'human', title: 'Case created', summary: 'Human created a bounded case and initialized reusable workers.', status: 'done' as any, detail: '', createdAt: new Date().toISOString() },
  { id: 'st-2', workerId: 'capability-guard', title: 'Capability guard', summary: 'Capability guard accepted the model and context budget.', status: 'done' as any, toolId: 'guard-1', detail: 'budget: standard\nworking: 128000 tokens', artifacts: [], createdAt: new Date().toISOString() },
  { id: 'st-3', workerId: 'profile-1', title: 'Analytical review', summary: 'Profile A supports the current direction.', status: 'done' as any, detail: '', artifacts: [], createdAt: new Date().toISOString() }
]

export const WithSteps = {
  args: { session, steps }
}

export const ChatOnly = {
  args: { session, steps: [] }
}
