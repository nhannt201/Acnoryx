import { tLang } from '@/core/localize'
import type { AttachmentManifest, FolderImportManifest } from '@shared/contracts'
import { AttachmentChip } from './AttachmentChip'
import { FolderCard } from './FolderCard'
import styles from '../WorkspaceApp.module.css'

export function ImportsPanel({
  attachments,
  folders,
  onOpenPath
}: {
  attachments: AttachmentManifest[]
  folders: FolderImportManifest[]
  onOpenPath: (targetPath: string) => void
}) {
  return (
    <div className={styles.importsPanel}>
      <div className={styles.panelHeader}>{tLang('imports.title', 'Imports')}</div>
      <div className={styles.attachmentRow}>
        {attachments.map((attachment) => (
          <AttachmentChip key={attachment.attachmentId} attachment={attachment} />
        ))}
        {attachments.length === 0 ? <span className={styles.emptyHint}>{tLang('imports.noAttachments', 'No attachments yet.')}</span> : null}
      </div>
      {folders.length ? (
        <div className={styles.folderGrid}>
          {folders.map((folder) => (
            <FolderCard key={folder.importId} folder={folder} onOpenPath={onOpenPath} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
