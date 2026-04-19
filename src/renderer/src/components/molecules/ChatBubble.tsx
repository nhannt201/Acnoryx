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
    // Strip model stop/special tokens that leak into output
    .replace(/<\|endoftext\|>/g, '')
    .replace(/<\|im_start\|>[\s\S]*/g, '')
    .replace(/<\|im_end\|>/g, '')
    .replace(/<\|eot_id\|>/g, '')
    .replace(/<\|start_header_id\|>[\s\S]*?<\|end_header_id\|>/g, '')
    .replace(/\[INST\][\s\S]*/g, '')
    .replace(/<<SYS>>[\s\S]*?<<\/SYS>>/g, '')
    // Collapse excess blank lines
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return cleaned
}

/**
 * Detect and extract the trailing "sources" block that looks like:
 * \n\n---\n**...**:\n1. [title](url)\n2. [title](url)
 */
function splitSourceBlock(content: string): { main: string; sources: Array<{ title: string; url: string }> } {
  const dividerIdx = content.lastIndexOf('\n\n---\n**')
  if (dividerIdx === -1) return { main: content, sources: [] }

  const main = content.slice(0, dividerIdx)
  const sourceSection = content.slice(dividerIdx)
  const linkRegex = /\d+\.\s*\[([^\]]+)\]\(([^)]+)\)/g
  const sources: Array<{ title: string; url: string }> = []
  let m: RegExpExecArray | null
  while ((m = linkRegex.exec(sourceSection)) !== null) {
    sources.push({ title: m[1], url: m[2] })
  }
  if (sources.length === 0) return { main: content, sources: [] }
  return { main, sources }
}

/** Open a URL in the OS default browser via window.open (Electron intercepts via setWindowOpenHandler) */
function openExternal(url: string) {
  window.open(url, '_blank', 'noopener')
}

export function ChatBubble({ message }: ChatBubbleProps) {
  const isUser = message.role === 'user'
  const isSystem = message.role === 'system'

  // Hide system messages (tool results) from display
  if (isSystem) return null

  // Hide empty assistant messages (tool-only iterations produce no visible text)
  if (!isUser && !message.isStreaming && !message.content?.trim()) return null

  const rawContent = cleanContentForDisplay(message.content)
  const { main, sources } = splitSourceBlock(rawContent)

  return (
    <div className={`${styles.wrapper} ${isUser ? styles.user : styles.assistant}`}>
      <div className={`${styles.bubble} ${isUser ? styles.userBubble : styles.assistantBubble}`}>
        {isUser ? (
          <div className={styles.content}>{message.content}</div>
        ) : (
          <div className={styles.markdown}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeHighlight]}
              components={{
                a: ({ href, children }) => (
                  <a
                    href={href}
                    onClick={(e) => {
                      if (href && (href.startsWith('http://') || href.startsWith('https://'))) {
                        e.preventDefault()
                        openExternal(href)
                      }
                    }}
                  >
                    {children}
                  </a>
                )
              }}
            >
              {main}
            </ReactMarkdown>
            {sources.length > 0 && (
              <div className={styles.sourcesRow}>
                <span className={styles.sourcesLabel}>🔗</span>
                {sources.map((s, i) => (
                  <button
                    key={i}
                    className={styles.sourceChip}
                    onClick={() => openExternal(s.url)}
                    title={s.url}
                  >
                    {i + 1}. {s.title.length > 40 ? s.title.slice(0, 40) + '…' : s.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {message.isStreaming && <span className={styles.cursor}>▋</span>}
      </div>
    </div>
  )
}
