import { useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Plus, Settings, Brain, ChevronDown, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/atoms'
import { SidebarItem } from '@/components/molecules'
import { useAppStore } from '@/stores/appStore'
import styles from './Sidebar.module.css'

export function Sidebar() {
  const { t } = useTranslation()
  const parentRef = useRef<HTMLDivElement>(null)
  const [memoryOpen, setMemoryOpen] = useState(false)

  const conversations = useAppStore((s) => s.conversations)
  const activeConversationId = useAppStore((s) => s.activeConversationId)
  const setActiveConversation = useAppStore((s) => s.setActiveConversation)
  const updateConversation = useAppStore((s) => s.updateConversation)
  const deleteConversation = useAppStore((s) => s.deleteConversation)
  const addConversation = useAppStore((s) => s.addConversation)
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen)
  const globalMemory = useAppStore((s) => s.globalMemory)
  const memoryEntries = useAppStore((s) => s.memoryEntries)
  const removeGlobalMemory = useAppStore((s) => s.removeGlobalMemory)
  const removeMemoryEntry = useAppStore((s) => s.removeMemoryEntry)

  const virtualizer = useVirtualizer({
    count: conversations.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 40,
    overscan: 5
  })

  const handleNewChat = () => {
    const newConv = {
      id: crypto.randomUUID(),
      title: `${t('chat.newChat')} ${conversations.length + 1}`,
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
    addConversation(newConv)
  }

  const handleRename = (id: string, newTitle: string) => {
    updateConversation(id, { title: newTitle })
  }

  const handleDelete = (id: string) => {
    deleteConversation(id)
  }

  return (
    <div className={styles.sidebar}>
      <div className={styles.header}>
        <span className={styles.appName}>Acnoryx</span>
        <IconButton
          icon={<Plus />}
          onClick={handleNewChat}
          tooltip={t('chat.newChat')}
        />
      </div>

      <div ref={parentRef} className={styles.list}>
        {conversations.length === 0 ? (
          <div className={styles.empty}>{t('chat.noChats')}</div>
        ) : (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative'
            }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const conv = conversations[virtualItem.index]
              return (
                <div
                  key={conv.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${virtualItem.size}px`,
                    transform: `translateY(${virtualItem.start}px)`
                  }}
                >
                  <SidebarItem
                    id={conv.id}
                    title={conv.title}
                    active={conv.id === activeConversationId}
                    onClick={() => setActiveConversation(conv.id)}
                    onRename={handleRename}
                    onDelete={handleDelete}
                  />
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Memory section */}
      <div className={styles.memorySection}>
        <button className={styles.memoryToggle} onClick={() => setMemoryOpen(!memoryOpen)}>
          <Brain size={13} />
          <span>{t('sidebar.memory', { defaultValue: 'Memory' })}</span>
          <span className={styles.memoryCount}>{globalMemory.length + memoryEntries.length}</span>
          <ChevronDown size={12} className={memoryOpen ? '' : styles.memoryRotated} />
        </button>
        {memoryOpen && (
          <div className={styles.memoryList}>
            {globalMemory.length === 0 && memoryEntries.length === 0 ? (
              <div className={styles.memoryEmpty}>{t('sidebar.noMemory', { defaultValue: 'No saved memory' })}</div>
            ) : (
              <>
                {globalMemory.map((entry) => (
                  <div key={entry.id} className={styles.memoryItem}>
                    <span className={styles.memoryKey}>{entry.key}</span>
                    <span className={styles.memoryValue}>{entry.value.slice(0, 60)}</span>
                    <button className={styles.memoryDelete} onClick={() => removeGlobalMemory(entry.id)}>
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}
                {memoryEntries.map((entry) => (
                  <div key={entry.id} className={styles.memoryItem}>
                    <span className={styles.memoryKey}>{entry.key}</span>
                    <span className={styles.memoryValue}>{entry.value.slice(0, 60)}</span>
                    <button className={styles.memoryDelete} onClick={() => removeMemoryEntry(entry.id)}>
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <div className={styles.footer}>
        <IconButton
          icon={<Settings />}
          onClick={() => setSettingsOpen(true)}
          tooltip={t('settings.title')}
        />
      </div>
    </div>
  )
}
