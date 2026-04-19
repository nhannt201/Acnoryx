import { useState } from 'react'
import { MessageSquare, Pencil, Trash2, Check, X } from 'lucide-react'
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

export function SidebarItem({ id, title, active, onClick, onRename, onDelete }: SidebarItemProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editValue, setEditValue] = useState(title)

  const handleRename = () => {
    const trimmed = editValue.trim()
    if (trimmed && trimmed !== title) {
      onRename(id, trimmed)
    }
    setIsEditing(false)
  }

  const handleCancel = () => {
    setEditValue(title)
    setIsEditing(false)
  }

  if (isEditing) {
    return (
      <div className={`${styles.item} ${styles.editing}`}>
        <input
          className={styles.editInput}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleRename()
            if (e.key === 'Escape') handleCancel()
          }}
          autoFocus
        />
        <IconButton icon={<Check />} size="sm" onClick={handleRename} />
        <IconButton icon={<X />} size="sm" onClick={handleCancel} />
      </div>
    )
  }

  return (
    <div className={`${styles.item} ${active ? styles.active : ''}`} onClick={onClick}>
      <MessageSquare size={14} className={styles.icon} />
      <span className={styles.title}>{title}</span>
      <div className={styles.actions}>
        <IconButton
          icon={<Pencil />}
          size="sm"
          onClick={(e) => { e.stopPropagation(); setIsEditing(true) }}
        />
        <IconButton
          icon={<Trash2 />}
          size="sm"
          onClick={(e) => { e.stopPropagation(); onDelete(id) }}
        />
      </div>
    </div>
  )
}
