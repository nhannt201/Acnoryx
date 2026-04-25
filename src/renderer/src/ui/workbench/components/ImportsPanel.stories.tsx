import type { Meta } from '@storybook/react'
import { ImportsPanel } from './ImportsPanel'

const meta: Meta = {
  title: 'Organisms/ImportsPanel',
  component: ImportsPanel,
  parameters: { layout: 'centered' },
  args: { onOpenPath: (p) => console.log('open', p) }
}

export default meta

const attachment1 = {
  attachmentId: 'att-1', originalName: 'report.pdf', importedPath: '/workspace/report.pdf', mimeType: 'application/pdf', size: 245760, checksum: 'abc123', sourceType: 'file' as any, ingestionStatus: 'ready' as any, preprocessingOutputs: [], modelDeliveryStrategy: 'inline_text' as any, tokenEstimate: 1200, relevanceTags: ['summary'], kind: 'document' as any
}

const attachment2 = {
  ...attachment1, attachmentId: 'att-2', originalName: 'image.png', size: 1048576, mimeType: 'image/png', ingestionStatus: 'processing' as any, modelDeliveryStrategy: 'preprocessed' as any, kind: 'image' as any
}

const folder = {
  importId: 'imp-1', originalPath: '/project/src', workingCopyPath: '/workspace/working-copy', manifestPath: '/imports/manifest.json', projectType: 'code_project', fileCount: 247, ignoredCount: 32, topImportantFiles: ['src/App.tsx', 'src/main.tsx']
}

export const WithImports = {
  args: { attachments: [attachment1, attachment2], folders: [folder], onOpenPath: (p) => console.log('open', p) }
}

export const Empty = {
  args: { attachments: [], folders: [], onOpenPath: (p) => console.log('open', p) }
}
