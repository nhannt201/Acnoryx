import type { Meta, StoryObj } from '@storybook/react'
import { Input } from './Input'

const meta: Meta<typeof Input> = {
  title: 'Atoms/Input',
  component: Input,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered'
  },
  decorators: [(Story) => <div style={{ width: 320 }}><Story /></div>]
}

export default meta
type Story = StoryObj<typeof Input>

export const Default: Story = {
  args: { placeholder: 'Enter text...' }
}

export const WithLabel: Story = {
  args: {
    label: 'Base URL',
    placeholder: 'http://localhost:11434'
  }
}

export const WithValue: Story = {
  args: {
    label: 'Base URL',
    value: 'http://localhost:11434',
    readOnly: true
  }
}

export const WithError: Story = {
  args: {
    label: 'Base URL',
    value: 'not-a-url',
    error: 'Invalid URL format'
  }
}

export const Disabled: Story = {
  args: {
    label: 'API Key',
    placeholder: 'sk-...',
    disabled: true
  }
}
