import type { Meta } from '@storybook/react'
import { SessionSidebar } from './SessionSidebar'

const meta: Meta = {
  title: 'Organisms/SessionSidebar',
  component: SessionSidebar,
  parameters: { layout: 'centered' },
  args: { language: 'en' as any, collapsed: false }
}

export default meta

const sessions = [
  { id: 's-1', title: 'Debug Electron UI flow', createdAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'completed' as any, rootPath: '/workspace' },
  { id: 's-2', title: 'MCP server audit and cleanup', createdAt: new Date(Date.now() - 3600000).toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'active' as any, rootPath: '/workspace' },
  { id: 's-3', title: 'Storybook component stories', createdAt: new Date(Date.now() - 60000).toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'active' as any, rootPath: '/workspace' }
]

export const Expanded = {
  args: { sessions, activeSessionId: 's-2', collapsed: false, onCreate: () => {}, onSelect: (id) => console.log(id), onDelete: (id) => console.log('delete', id), onOpenSettings: () => {} }
}

export const Collapsed = {
  args: { sessions, activeSessionId: 's-1', collapsed: true, onCreate: () => {}, onSelect: (id) => console.log(id), onDelete: (id) => console.log('delete', id), onOpenSettings: () => {} }
}

export const Empty = {
  args: { sessions: [], activeSessionId: null, collapsed: false, onCreate: () => {}, onSelect: (id) => console.log(id), onDelete: (id) => console.log('delete', id), onOpenSettings: () => {} }
}
