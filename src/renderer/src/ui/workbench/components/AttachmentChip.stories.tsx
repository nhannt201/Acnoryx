import type { Meta } from '@storybook/react'
import { AttachmentChip } from './AttachmentChip'

const meta: Meta = {
  title: 'Atoms/AttachmentChip',
  component: AttachmentChip,
  parameters: { layout: 'centered' },
  args: { attachment: {
    attachmentId: 'att-1',
    originalName: 'report.pdf',
    importedPath: '/workspace/report.pdf',
    mimeType: 'application/pdf',
    size: 245760,
    checksum: 'abc123',
    sourceType: 'file',
    ingestionStatus: 'ready',
    preprocessingOutputs: [],
    modelDeliveryStrategy: 'inline_text',
    tokenEstimate: 1200,
    relevanceTags: ['summary'],
    kind: 'document' as any
  } }
}

export default meta

export const Primary = {
  args: { attachment: {
    attachmentId: 'att-1',
    originalName: 'report.pdf',
    importedPath: '/workspace/report.pdf',
    mimeType: 'application/pdf',
    size: 245760,
    checksum: 'abc123',
    sourceType: 'file' as any,
    ingestionStatus: 'ready',
    preprocessingOutputs: [],
    modelDeliveryStrategy: 'inline_text',
    tokenEstimate: 1200,
    relevanceTags: ['summary'],
    kind: 'document' as any
  } }
}

export const LargeFile = {
  args: { attachment: {
    ...Primary.args.attachment,
    originalName: 'dataset.csv',
    size: 5242880,
    ingestionStatus: 'too_large' as any,
    modelDeliveryStrategy: 'preprocessed' as any,
    kind: 'data' as any
  } }
}
