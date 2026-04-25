import type { Meta } from '@storybook/react'
import { TodoPanel } from './TodoPanel'

const meta: Meta = {
  title: 'Organisms/TodoPanel',
  component: TodoPanel,
  parameters: { layout: 'centered' },
  args: { session: { summary: { id: 's-1', title: 'Test', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'active' as any, rootPath: '/workspace' }, settingsSnapshot: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama' as any, baseUrl: '', modelId: '' } }, history: [], todos: [], attachments: [], folderImports: [] }, language: 'en' as any }
}

export default meta

const sessionWithTodos = {
  summary: { id: 's-1', title: 'Test', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'active' as any, rootPath: '/workspace' },
  settingsSnapshot: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama' as any, baseUrl: '', modelId: '' } },
  history: [],
  todos: [
    { id: 't-1', title: 'Validate capability and context budget', purpose: 'Confirm the selected model can run safely.', ownerAgent: 'capability-guard', status: 'done' as any, dependsOn: [], outputLinks: [], lastUpdate: new Date().toISOString() },
    { id: 't-2', title: 'Review consensus and task framing', purpose: 'Record the 4-profile decision.', ownerAgent: 'consensus-manager', status: 'done' as any, dependsOn: [], outputLinks: [], lastUpdate: new Date().toISOString() },
    { id: 't-3', title: 'Inspect imported folder working copy', purpose: 'Retrieve only relevant files.', ownerAgent: 'file-agent', status: 'pending' as any, dependsOn: ['t-1'], outputLinks: ['/workspace/working-copy'], lastUpdate: new Date().toISOString() }
  ],
  attachments: [],
  folderImports: []
} satisfies any

export const WithTodos = {
  args: { session: sessionWithTodos, language: 'en' as any }
}

export const Empty = {
  args: { session: { summary: { id: 's-1', title: 'Test', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'idle' as any, rootPath: '/workspace' }, settingsSnapshot: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama' as any, baseUrl: '', modelId: '' } }, history: [], todos: [], attachments: [], folderImports: [] }, language: 'en' as any }
}
