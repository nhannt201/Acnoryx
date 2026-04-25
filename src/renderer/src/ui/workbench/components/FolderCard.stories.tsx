import type { Meta } from '@storybook/react'
import { FolderCard } from './FolderCard'

const meta: Meta = {
  title: 'Organisms/FolderCard',
  component: FolderCard,
  parameters: { layout: 'centered' },
  args: { folder: {
    importId: 'imp-1',
    originalPath: '/project/src',
    workingCopyPath: '/workspace/working-copy',
    manifestPath: '/imports/manifest.json',
    projectType: 'code_project',
    fileCount: 247,
    ignoredCount: 32,
    topImportantFiles: ['src/App.tsx', 'src/main.tsx', 'vite.config.ts']
  }, onOpenPath: (p) => console.log('open', p) }
}

export default meta

export const CodeProject = {
  args: { folder: {
    importId: 'imp-1',
    originalPath: '/project/src',
    workingCopyPath: '/workspace/working-copy',
    manifestPath: '/imports/manifest.json',
    projectType: 'code_project',
    fileCount: 247,
    ignoredCount: 32,
    topImportantFiles: ['src/App.tsx', 'src/main.tsx', 'vite.config.ts']
  }, onOpenPath: (p) => console.log('open', p) }
}

export const EmptyFiles = {
  args: { folder: {
    importId: 'imp-2',
    originalPath: '/docs',
    workingCopyPath: '/workspace/docs-copy',
    manifestPath: '/imports/docs-manifest.json',
    projectType: 'documentation',
    fileCount: 18,
    ignoredCount: 0,
    topImportantFiles: []
  }, onOpenPath: (p) => console.log('open', p) }
}
