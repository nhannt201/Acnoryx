import { FolderOpen, FolderPlus, FolderTree, Link2 } from 'lucide-react'
import type { FolderImportManifest } from '@shared/contracts'
import styles from '../WorkspaceApp.module.css'

export function FolderCard({ folder, onOpenPath }: { folder: FolderImportManifest; onOpenPath: (targetPath: string) => void }) {
  return (
    <div className={styles.folderCard}>
      <div className={styles.folderCardHeader}>
        <div className={styles.folderCardTitle}>
          <FolderTree size={14} />
          <span>{folder.projectType}</span>
        </div>
        <span className={styles.attachmentChip}>indexed</span>
      </div>
      <div className={styles.folderCardMeta}>
        <span>{folder.fileCount} files</span>
        <span>{folder.ignoredCount} ignored</span>
      </div>
      <div className={styles.folderCardList}>
        {folder.topImportantFiles.length > 0 ? folder.topImportantFiles.slice(0, 4).map((file) => (
          <span key={file} className={styles.artifactChip}>{file}</span>
        )) : <span className={styles.emptyHint}>No priority files yet.</span>}
      </div>
      <div className={styles.folderCardActions}>
        <button className={styles.secondaryButton} type="button" onClick={() => onOpenPath(folder.workingCopyPath)}>
          <FolderOpen size={14} />
          <span>Working copy</span>
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => onOpenPath(folder.manifestPath)}>
          <Link2 size={14} />
          <span>Manifest</span>
        </button>
      </div>
    </div>
  )
}
