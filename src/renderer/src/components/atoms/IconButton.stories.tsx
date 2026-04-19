import type { Meta, StoryObj } from '@storybook/react'
import { Settings, Plus, Trash2, Pencil, Send, Square, X, Globe, Brain } from 'lucide-react'
import { IconButton } from './IconButton'

const meta: Meta<typeof IconButton> = {
  title: 'Atoms/IconButton',
  component: IconButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered'
  }
}

export default meta
type Story = StoryObj<typeof IconButton>

export const Ghost: Story = {
  args: {
    icon: <Settings />,
    variant: 'ghost',
    size: 'md',
    tooltip: 'Settings'
  }
}

export const Filled: Story = {
  args: {
    icon: <Plus />,
    variant: 'filled',
    size: 'md',
    tooltip: 'New Chat'
  }
}

export const Disabled: Story = {
  args: {
    icon: <Send />,
    disabled: true,
    tooltip: 'Send'
  }
}

export const AllSizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <IconButton icon={<Settings />} size="sm" tooltip="Small" />
      <IconButton icon={<Settings />} size="md" tooltip="Medium" />
      <IconButton icon={<Settings />} size="lg" tooltip="Large" />
    </div>
  )
}

export const AllIcons: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', maxWidth: 300 }}>
      {[
        { icon: <Settings />, label: 'Settings' },
        { icon: <Plus />, label: 'New' },
        { icon: <Trash2 />, label: 'Delete' },
        { icon: <Pencil />, label: 'Edit' },
        { icon: <Send />, label: 'Send' },
        { icon: <Square />, label: 'Stop' },
        { icon: <X />, label: 'Close' },
        { icon: <Globe />, label: 'Browser' },
        { icon: <Brain />, label: 'Think' }
      ].map(({ icon, label }) => (
        <IconButton key={label} icon={icon} tooltip={label} />
      ))}
    </div>
  )
}
