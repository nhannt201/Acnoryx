import { useState, useRef, useCallback } from 'react'
import { Send, Square, Paperclip, X, FileText, Image as ImageIcon, FolderOpen, FolderSearch, ShieldCheck, ShieldAlert, ArrowUp, CirclePause, ListPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/atoms'
import { useAppStore } from '@/stores/appStore'
import type { FileAttachment } from '@/types'
import styles from './ChatInput.module.css'

const ACCEPTED_TYPES = [
  'text/plain',
  'text/csv',
  'text/html',
  'text/css',
  'text/javascript',
  'text/markdown',
  'application/json',
  'application/xml',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/svg+xml'
]

const ACCEPTED_EXTENSIONS = '.txt,.csv,.html,.css,.js,.ts,.jsx,.tsx,.json,.xml,.md,.py,.yaml,.yml,.toml,.sh,.bat,.png,.jpg,.jpeg,.gif,.webp,.svg'

interface ChatInputProps {
  onSend: (message: string, attachments?: FileAttachment[]) => void
  onStop: () => void
  isStreaming: boolean
  disabled?: boolean
}

export function ChatInput({ onSend, onStop, isStreaming, disabled }: ChatInputProps) {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [attachments, setAttachments] = useState<FileAttachment[]>([])
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleSend = useCallback(() => {
    const trimmed = value.trim()
    if ((!trimmed && attachments.length === 0) || disabled) return
    onSend(trimmed, attachments.length > 0 ? attachments : undefined)
    setValue('')
    setAttachments([])
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }, [value, attachments, disabled, onSend])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Enter to send, Shift+Enter for newline
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleInput = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`
    }
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files) return

    const newAttachments: FileAttachment[] = []

    for (const file of Array.from(files)) {
      if (file.size > 10 * 1024 * 1024) continue // Skip files > 10MB

      const attachment: FileAttachment = {
        id: crypto.randomUUID(),
        name: file.name,
        type: file.type,
        size: file.size
      }

      if (file.type.startsWith('image/')) {
        attachment.dataUrl = await readFileAsDataUrl(file)
      } else {
        attachment.content = await readFileAsText(file)
      }

      newAttachments.push(attachment)
    }

    setAttachments((prev) => [...prev, ...newAttachments])
    e.target.value = ''
  }

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id))
  }

  const isImage = (type: string) => type.startsWith('image/')

  const activeConversationId = useAppStore((s) => s.activeConversationId)
  const conversations = useAppStore((s) => s.conversations)
  const updateConversation = useAppStore((s) => s.updateConversation)
  const executionMode = useAppStore((s) => s.executionMode)
  const setExecutionMode = useAppStore((s) => s.setExecutionMode)

  // Workspace is stored per-conversation
  const workspacePath = conversations.find((c) => c.id === activeConversationId)?.workspacePath ?? null

  const handleSelectFolder = async () => {
    if (!activeConversationId || !workspacePath) return
    try {
      await (window as any).api?.openFolder?.(workspacePath)
    } catch { /* ignore */ }
  }

  const handleSelectNewWorkspace = async () => {
    if (!activeConversationId) return
    try {
      const result = await (window as any).api?.selectFolder?.()
      if (result) updateConversation(activeConversationId, { workspacePath: result })
    } catch {
      const path = prompt(t('chat.enterWorkspacePath'))
      if (path) updateConversation(activeConversationId, { workspacePath: path })
    }
  }
  const handleFolderAttach = async () => {
    try {
      const files = await (window as any).api?.selectFolderFiles?.()
      if (!files || files.length === 0) return
      const newAttachments: FileAttachment[] = files.map((f: { name: string; size: number; content?: string }) => ({
        id: crypto.randomUUID(),
        name: f.name,
        type: 'text/plain',
        size: f.size,
        content: f.content
      }))
      setAttachments((prev) => [...prev, ...newAttachments])
    } catch { /* ignore */ }
  }
  const folderName = workspacePath ? workspacePath.split(/[\\/]/).pop() : null

  return (
    <div className={styles.container}>
      {attachments.length > 0 && (
        <div className={styles.attachments}>
          {attachments.map((att) => (
            <div key={att.id} className={styles.attachmentChip}>
              {isImage(att.type) ? (
                att.dataUrl ? (
                  <img src={att.dataUrl} alt={att.name} className={styles.attachmentThumb} />
                ) : (
                  <ImageIcon size={14} />
                )
              ) : (
                <FileText size={14} />
              )}
              <span className={styles.attachmentName}>{att.name}</span>
              <button
                className={styles.attachmentRemove}
                onClick={() => removeAttachment(att.id)}
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className={styles.inputRow}>
        <div className={styles.textareaWrapper}>
          <textarea
            ref={textareaRef}
            className={styles.textarea}
            placeholder={t('chat.placeholder')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            rows={1}
            disabled={disabled}
          />
        </div>
        <div className={styles.sendActions}>
          {isStreaming ? (
            <>
              {value.trim() && (
                <button
                  className={styles.queueBtn}
                  onClick={handleSend}
                  title={t('chat.sendQueue')}
                >
                  <ListPlus size={15} />
                </button>
              )}
              <button
                className={styles.stopBtn}
                onClick={onStop}
                title={t('chat.stop')}
              >
                <CirclePause size={18} />
              </button>
            </>
          ) : (
            <button
              className={`${styles.sendBtn} ${(!value.trim() && attachments.length === 0) || disabled ? styles.sendDisabled : ''}`}
              onClick={handleSend}
              disabled={(!value.trim() && attachments.length === 0) || disabled}
              title={t('chat.send')}
            >
              <ArrowUp size={18} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <IconButton
            icon={<Paperclip />}
            size="xs"
            tooltip={t('chat.attach')}
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled}
          />
          <IconButton
            icon={<FolderSearch />}
            size="xs"
            tooltip={t('attachFolder', { defaultValue: 'Đính kèm thư mục' })}
            onClick={handleFolderAttach}
            disabled={disabled}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_EXTENSIONS}
            className={styles.hiddenInput}
            onChange={handleFileSelect}
          />
          <button
            className={styles.workspaceBtn}
            onClick={workspacePath ? handleSelectFolder : handleSelectNewWorkspace}
            onContextMenu={(e) => { e.preventDefault(); handleSelectNewWorkspace() }}
            title={workspacePath ? t('openWorkspaceFolder') : t('chat.selectWorkspace')}
          >
            <FolderOpen size={13} />
            <span>{folderName || t('chat.noWorkspace')}</span>
          </button>
        </div>
        <div className={styles.toolbarRight}>
          <button
            className={`${styles.modeBtn} ${executionMode === 'auto' ? styles.modeAuto : styles.modeAsk}`}
            onClick={() => setExecutionMode(executionMode === 'auto' ? 'ask' : 'auto')}
            title={executionMode === 'auto' ? t('chat.modeAuto') : t('chat.modeAsk')}
          >
            {executionMode === 'auto' ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
            <span>{executionMode === 'auto' ? t('chat.modeAutoShort') : t('chat.modeAskShort')}</span>
          </button>
          <span className={styles.hint}>{t('chat.sendHint')}</span>
        </div>
      </div>
    </div>
  )
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsText(file)
  })
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}
