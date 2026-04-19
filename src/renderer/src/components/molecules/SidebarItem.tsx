import { MessageSquare, Trash2 } from 'lucide-react'
import { IconButton } from '@/components/atoms'
import styles from './SidebarItem.module.css'

interface SidebarItemProps {
  id: string
  title: string
  active: boolean
  onClick: () => void
  onRename: (id: string, newTitle: string) => void
  onDelete: (id: string) => void
}

export function SidebarItem({ id, title, active, onClick, onDelete }: SidebarItemProps) {
  return (
    <div className={`${styles.item} ${active ? styles.active : ''}`} onClick={onClick}>
      <MessageSquare size={14} className={styles.icon} />
      <span className={styles.title}>{title}</span>
      <div className={styles.actions}>
        <IconButton
          icon={<Trash2 />}
          size="sm"
          onClick={(e) => { e.stopPropagation(); onDelete(id) }}
        />
      </div>
    </div>
  )
}
