import { useState, useRef, useCallback } from 'react'
import { Send, Square, Paperclip, X, FileText, Image as ImageIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/atoms'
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
    // Shift+Enter or Ctrl+Enter to send, Enter for newline
    if ((e.key === 'Enter' && (e.shiftKey || e.ctrlKey)) && !e.metaKey) {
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
        <IconButton
          icon={<Paperclip />}
          size="sm"
          tooltip={t('chat.attach')}
          onClick={() => fileInputRef.current?.click()}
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
        {isStreaming ? (
          <IconButton
            icon={<Square />}
            onClick={onStop}
            tooltip={t('chat.stop')}
            variant="filled"
            size="sm"
          />
        ) : (
          <button
            className={`${styles.sendBtn} ${(!value.trim() && attachments.length === 0) || disabled ? styles.sendDisabled : ''}`}
            onClick={handleSend}
            disabled={(!value.trim() && attachments.length === 0) || disabled}
            title={t('chat.send')}
          >
            <Send size={16} />
          </button>
        )}
      </div>
      <div className={styles.hint}>
        <span>{t('chat.sendHint')}</span>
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
