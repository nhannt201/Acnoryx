import { useRef, useEffect, useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { ChatBubble, ChatInput, ThinkingBlock } from '@/components/molecules'
import { Badge, Button, Text } from '@/components/atoms'
import { TodoPanel } from '@/components/organisms/TodoPanel'
import { useAppStore } from '@/stores/appStore'
import { sendChatMessage } from '@/utils/api'
import type { ChatMessage, ChatError, FileAttachment } from '@/types'
import styles from './ChatPanel.module.css'

export function ChatPanel() {
  const { t } = useTranslation()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const providerConfig = useAppStore((s) => s.providerConfig)
  const activeConversationId = useAppStore((s) => s.activeConversationId)
  const conversations = useAppStore((s) => s.conversations)
  const updateConversation = useAppStore((s) => s.updateConversation)
  const isStreaming = useAppStore((s) => s.isStreaming)
  const setIsStreaming = useAppStore((s) => s.setIsStreaming)
  const todoPlans = useAppStore((s) => s.todoPlans)

  const [thinkingContent, setThinkingContent] = useState('')
  const [thinkingDuration, setThinkingDuration] = useState(0)
  const [isThinking, setIsThinking] = useState(false)

  const activeConversation = conversations.find((c) => c.id === activeConversationId)
  const messages = activeConversation?.messages || []
  const activePlan = todoPlans.find((p) => p.conversationId === activeConversationId)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const classifyError = (err: Error): ChatError => {
    const msg = err.message.toLowerCase()
    if (err.name === 'AbortError') return { type: 'aborted', message: t('chat.stopped'), retryable: false }
    if (msg.includes('timeout') || msg.includes('timed out')) return { type: 'timeout', message: t('chat.errorTimeout'), retryable: true }
    if (msg.includes('fetch') || msg.includes('network') || msg.includes('failed')) return { type: 'network', message: t('chat.errorNetwork'), retryable: true }
    if (msg.includes('413') || msg.includes('token') || msg.includes('too long') || msg.includes('context length'))
      return { type: 'token_limit', message: t('chat.errorTokenLimit'), retryable: false }
    if (msg.includes('500') || msg.includes('502') || msg.includes('503'))
      return { type: 'api_error', message: `${t('chat.errorApi')}: ${err.message}`, retryable: true }
    return { type: 'unknown', message: err.message, retryable: true }
  }

  const handleSend = useCallback(async (content: string, attachments?: FileAttachment[]) => {
    if (!activeConversationId || !providerConfig.model) return

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      timestamp: Date.now(),
      attachments: attachments && attachments.length > 0 ? attachments : undefined
    }

    const updatedMessages = [...messages, userMsg]
    updateConversation(activeConversationId, {
      messages: updatedMessages,
      updatedAt: Date.now()
    })

    setIsStreaming(true)
    setIsThinking(true)
    setThinkingContent('')

    const thinkingStart = Date.now()
    const abortController = new AbortController()
    abortRef.current = abortController

    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      isStreaming: true
    }

    let fullContent = ''
    let thinkingDone = false

    try {
      // Build messages for API including attachment content
      const apiMessages = updatedMessages.map((m) => {
        let msgContent = m.content
        if (m.attachments && m.attachments.length > 0) {
          const fileDescriptions = m.attachments
            .map((a) => {
              if (a.content) return `[File: ${a.name}]\n${a.content}`
              return `[Attached file: ${a.name} (${a.type}, ${(a.size / 1024).toFixed(1)}KB)]`
            })
            .join('\n\n')
          msgContent = `${msgContent}\n\n${fileDescriptions}`
        }
        return { role: m.role, content: msgContent }
      })

      await sendChatMessage(
        providerConfig.baseUrl,
        providerConfig.provider,
        providerConfig.model,
        apiMessages,
        (text) => {
          if (!thinkingDone) {
            thinkingDone = true
            setIsThinking(false)
            setThinkingDuration((Date.now() - thinkingStart) / 1000)
          }
          fullContent += text
          updateConversation(activeConversationId, {
            messages: [...updatedMessages, { ...assistantMsg, content: fullContent }],
            updatedAt: Date.now()
          })
        },
        abortController.signal
      )
    } catch (err) {
      const chatError = classifyError(err as Error)
      if (chatError.type !== 'aborted') {
        updateConversation(activeConversationId, {
          messages: [
            ...updatedMessages,
            {
              ...assistantMsg,
              content: fullContent,
              error: chatError,
              isStreaming: false
            }
          ],
          updatedAt: Date.now()
        })
        setIsStreaming(false)
        setIsThinking(false)
        abortRef.current = null
        return
      }
    }

    updateConversation(activeConversationId, {
      messages: [
        ...updatedMessages,
        {
          ...assistantMsg,
          content: fullContent,
          thinking: thinkingContent,
          thinkingDuration: (Date.now() - thinkingStart) / 1000,
          isStreaming: false
        }
      ],
      updatedAt: Date.now()
    })

    setIsStreaming(false)
    setIsThinking(false)
    abortRef.current = null
  }, [activeConversationId, messages, providerConfig, updateConversation, setIsStreaming, thinkingContent, t])

  const handleRetry = useCallback((errorMsgId: string) => {
    if (!activeConversationId) return
    // Remove the error message and resend the last user message
    const errorIdx = messages.findIndex((m) => m.id === errorMsgId)
    if (errorIdx < 0) return
    const withoutError = messages.slice(0, errorIdx)
    const lastUserMsg = [...withoutError].reverse().find((m) => m.role === 'user')
    if (!lastUserMsg) return
    updateConversation(activeConversationId, { messages: withoutError, updatedAt: Date.now() })
    handleSend(lastUserMsg.content, lastUserMsg.attachments)
  }, [activeConversationId, messages, updateConversation, handleSend])

  const handleStop = () => {
    abortRef.current?.abort()
    setIsStreaming(false)
    setIsThinking(false)
  }

  // Welcome screen when no messages
  if (activeConversation && messages.length === 0) {
    return (
      <div className={styles.panel}>
        {activePlan && <TodoPanel plan={activePlan} />}
        <div className={styles.welcome}>
          <div className={styles.welcomeLogo}>
            <Text as="h1" size="2xl" weight="bold" color="primary">Acnoryx</Text>
          </div>
          <Text as="p" size="lg" color="secondary" align="center">
            {t('chat.welcomeMessage')}
          </Text>
          <div className={styles.welcomeHints}>
            <Text size="sm" color="tertiary">{t('chat.welcomeHint')}</Text>
          </div>
        </div>
        <ChatInput
          onSend={handleSend}
          onStop={handleStop}
          isStreaming={isStreaming}
          disabled={!providerConfig.model}
        />
      </div>
    )
  }

  if (!activeConversation) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>
          <Text size="md" color="tertiary">{t('chat.startMessage')}</Text>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.panel}>
      {activePlan && <TodoPanel plan={activePlan} />}
      <div className={styles.contextBar}>
        <span className={styles.contextLabel}>{t('chat.context')}</span>
        <Badge size="xs">{messages.length} msgs</Badge>
      </div>

      <div className={styles.messages}>
        {messages.map((msg) => (
          <div key={msg.id}>
            {msg.role === 'assistant' && msg.thinking && (
              <ThinkingBlock
                content={msg.thinking}
                duration={msg.thinkingDuration}
                isThinking={false}
              />
            )}
            <ChatBubble message={msg} />
            {msg.error && (
              <div className={styles.errorRow}>
                <AlertCircle size={14} />
                <Text size="xs" color="error">{msg.error.message}</Text>
                {msg.error.retryable && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => handleRetry(msg.id)}
                  >
                    <RefreshCw size={12} />
                    {t('chat.retry')}
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
        {isThinking && (
          <ThinkingBlock content={thinkingContent} isThinking={true} />
        )}
        <div ref={messagesEndRef} />
      </div>

      <ChatInput
        onSend={handleSend}
        onStop={handleStop}
        isStreaming={isStreaming}
        disabled={!providerConfig.model}
      />
    </div>
  )
}
