import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import type { ChatMessage } from '@/types'
import styles from './ChatBubble.module.css'

interface ChatBubbleProps {
  message: ChatMessage
}

/**
 * Strip tool_call blocks and tool_result XML from content before display.
 * These are internal protocol artifacts not meant for end users.
 */
function cleanContentForDisplay(content: string): string {
  let cleaned = content
    // Remove ```tool_call blocks
    .replace(/```tool_call\s*\n[\s\S]*?\n```/g, '')
    // Remove <tool_call> XML blocks
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '')
    // Remove <tool_result> XML blocks
    .replace(/<tool_result[\s\S]*?<\/tool_result>/g, '')
    // Remove {"tool_calls": [...]} JSON blocks
    .replace(/\{"tool_calls"\s*:\s*\[[\s\S]*?\]\s*\}/g, '')
    // Collapse excess blank lines
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return cleaned
}

export function ChatBubble({ message }: ChatBubbleProps) {
  const isUser = message.role === 'user'
  const isSystem = message.role === 'system'

  // Hide system messages (tool results) from display
  if (isSystem) return null

  return (
    <div className={`${styles.wrapper} ${isUser ? styles.user : styles.assistant}`}>
      <div className={`${styles.bubble} ${isUser ? styles.userBubble : styles.assistantBubble}`}>
        {isUser ? (
          <div className={styles.content}>{message.content}</div>
        ) : (
          <div className={styles.markdown}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {cleanContentForDisplay(message.content)}
            </ReactMarkdown>
          </div>
        )}
        {message.isStreaming && <span className={styles.cursor}>▋</span>}
      </div>
    </div>
  )
}
