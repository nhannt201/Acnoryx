import type { Meta } from '@storybook/react'
import { TerminalPanel } from './TerminalPanel'

const meta: Meta = {
  title: 'Organisms/TerminalPanel',
  component: TerminalPanel,
  parameters: { layout: 'centered' },
  args: { language: 'en' as any, workspacePath: '/workspace' }
} satisfies Meta

export default meta

// Note: TerminalPanel depends on window.acnoryx.* Electron IPC and useWorkbenchStore Zustand store.
// These stories show static UI structure only — interactive features require the Electron environment.

const session = {
  summary: { id: 's-1', title: 'Test', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'active' as any, rootPath: '/workspace' },
  settingsSnapshot: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama' as any, baseUrl: '', modelId: '' } },
  history: [], todos: [], attachments: [], folderImports: []
} satisfies any

export const WithWorkspace = {
  args: { language: 'en' as any, workspacePath: '/workspace' }
}

export const NoWorkspace = {
  args: { language: 'en' as any, workspacePath: null }
}
