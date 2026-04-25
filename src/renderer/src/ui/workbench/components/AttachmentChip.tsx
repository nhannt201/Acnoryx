import { formatBytes } from '../helpers'
import type { AttachmentManifest } from '@shared/contracts'
import styles from '../WorkspaceApp.module.css'

export function AttachmentChip({ attachment }: { attachment: AttachmentManifest }) {
  return (
    <span className={styles.attachmentChip}>
      {attachment.originalName} · {attachment.kind} · {formatBytes(attachment.size)} · {attachment.modelDeliveryStrategy} · {attachment.ingestionStatus}
    </span>
  )
}
