import type { Meta } from '@storybook/react'
import { BrowserPanel } from './BrowserPanel'

const meta: Meta = {
  title: 'Organisms/BrowserPanel',
  component: BrowserPanel,
  parameters: { layout: 'centered' },
  args: { language: 'en' as any, surfaceVisible: true }
} satisfies Meta

export default meta

// Note: BrowserPanel depends on window.acnoryx.* Electron IPC and useWorkbenchStore Zustand store.
// These stories show static UI structure only — interactive features require the Electron environment.

const session = {
  summary: { id: 's-1', title: 'Test', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'active' as any, rootPath: '/workspace' },
  settingsSnapshot: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama' as any, baseUrl: '', modelId: '' } },
  history: [], todos: [], attachments: [], folderImports: []
} satisfies any

const pickedElement = {
  id: 'pick-1', sessionId: 's-1', url: 'https://example.com', selector: '#main > h1', xpath: '/html/body/div/h1', text: 'Hello World', tagName: 'H1', attributes: { class: 'title' }, boundingBox: { x: 100, y: 50, width: 200, height: 30 }, createdAt: new Date().toISOString()
} satisfies any

export const NoTab = {
  args: { session, language: 'en' as any, pickedElement: null, onPickSaved: () => {}, onAttachElement: () => {}, surfaceVisible: true }
}

export const WithActiveTab = {
  args: { session, language: 'en' as any, pickedElement: null, onPickSaved: () => {}, onAttachElement: () => {}, surfaceVisible: true }
}

export const WithPickedElement = {
  args: { session, language: 'en' as any, pickedElement, onPickSaved: () => {}, onAttachElement: () => {}, surfaceVisible: false }
}
