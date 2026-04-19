import type { Meta, StoryObj } from '@storybook/react'
import { Select } from './Select'

const meta: Meta<typeof Select> = {
  title: 'Atoms/Select',
  component: Select,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered'
  },
  decorators: [(Story) => <div style={{ width: 280 }}><Story /></div>]
}

export default meta
type Story = StoryObj<typeof Select>

const modelOptions = [
  { value: 'llama3.2:3b', label: 'llama3.2:3b (2.0GB)' },
  { value: 'llama3.2:7b', label: 'llama3.2:7b (4.7GB)' },
  { value: 'qwen2.5-coder:7b', label: 'qwen2.5-coder:7b (4.7GB)' },
  { value: 'deepseek-r1:8b', label: 'deepseek-r1:8b (5.2GB)' }
]

export const Default: Story = {
  args: {
    label: 'Model',
    options: modelOptions,
    placeholder: 'Select a model'
  }
}

export const WithValue: Story = {
  args: {
    label: 'Model',
    options: modelOptions,
    value: 'llama3.2:3b'
  }
}

export const Disabled: Story = {
  args: {
    label: 'Model',
    options: [],
    placeholder: 'No models found',
    disabled: true
  }
}

export const NoLabel: Story = {
  args: {
    options: modelOptions,
    placeholder: 'Select...'
  }
}
