import type { Meta, StoryObj } from '@storybook/react'
import { ChatBubble } from './ChatBubble'

const meta: Meta<typeof ChatBubble> = {
  title: 'Molecules/ChatBubble',
  component: ChatBubble,
  tags: ['autodocs'],
  decorators: [(Story) => <div style={{ width: 520 }}><Story /></div>]
}

export default meta
type Story = StoryObj<typeof ChatBubble>

export const UserMessage: Story = {
  args: {
    message: {
      id: '1',
      role: 'user',
      content: 'How do I implement a binary search algorithm in Python?',
      timestamp: Date.now()
    }
  }
}

export const AssistantMessage: Story = {
  args: {
    message: {
      id: '2',
      role: 'assistant',
      content: 'Here\'s a binary search implementation in Python:\n\n```python\ndef binary_search(arr, target):\n    left, right = 0, len(arr) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        if arr[mid] == target:\n            return mid\n        elif arr[mid] < target:\n            left = mid + 1\n        else:\n            right = mid - 1\n    return -1\n```\n\nTime complexity: O(log n)',
      timestamp: Date.now()
    }
  }
}

export const StreamingMessage: Story = {
  args: {
    message: {
      id: '3',
      role: 'assistant',
      content: 'Let me think about this...',
      timestamp: Date.now(),
      isStreaming: true
    }
  }
}

export const Conversation: Story = {
  render: () => (
    <div style={{ width: 520, display: 'flex', flexDirection: 'column' }}>
      <ChatBubble message={{ id: '1', role: 'user', content: 'Hello! Can you help me?', timestamp: Date.now() }} />
      <ChatBubble message={{ id: '2', role: 'assistant', content: 'Of course! What do you need help with?', timestamp: Date.now() }} />
      <ChatBubble message={{ id: '3', role: 'user', content: 'Explain React hooks briefly.', timestamp: Date.now() }} />
      <ChatBubble message={{ id: '4', role: 'assistant', content: 'React hooks let you use state and lifecycle features in functional components.\n\nKey hooks:\n• useState – manage local state\n• useEffect – handle side effects\n• useCallback – memoize functions\n• useMemo – memoize values', timestamp: Date.now() }} />
    </div>
  )
}
