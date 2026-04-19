import type { ChatMessage } from '@/types'
import styles from './ChatBubble.module.css'

interface ChatBubbleProps {
  message: ChatMessage
}

export function ChatBubble({ message }: ChatBubbleProps) {
  const isUser = message.role === 'user'

  return (
    <div className={`${styles.wrapper} ${isUser ? styles.user : styles.assistant}`}>
      <div className={`${styles.bubble} ${isUser ? styles.userBubble : styles.assistantBubble}`}>
        <div className={styles.content}>{message.content}</div>
        {message.isStreaming && <span className={styles.cursor}>▋</span>}
      </div>
    </div>
  )
}
