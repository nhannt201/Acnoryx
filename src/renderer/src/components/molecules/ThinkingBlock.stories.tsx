import type { Meta, StoryObj } from '@storybook/react'
import { ThinkingBlock } from './ThinkingBlock'

const meta: Meta<typeof ThinkingBlock> = {
  title: 'Molecules/ThinkingBlock',
  component: ThinkingBlock,
  tags: ['autodocs'],
  decorators: [(Story) => <div style={{ width: 520 }}><Story /></div>]
}

export default meta
type Story = StoryObj<typeof ThinkingBlock>

export const Thinking: Story = {
  args: {
    content: 'The user is asking about binary search. Let me think through the approach...\n\nFirst, I need to establish the base case: the array must be sorted.\nThen I calculate the midpoint and compare with target...',
    isThinking: true
  }
}

export const Done: Story = {
  args: {
    content: 'The user is asking about binary search. Let me think through the approach...\n\nFirst, I need to establish the base case: the array must be sorted.\nThen I calculate the midpoint and compare with target.\nTime complexity is O(log n) which is optimal for sorted arrays.',
    duration: 2.4,
    isThinking: false
  }
}
