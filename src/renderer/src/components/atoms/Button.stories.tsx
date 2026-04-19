import type { Meta, StoryObj } from '@storybook/react'
import { Plus, Download, Trash2 } from 'lucide-react'
import { Button } from './Button'

const meta: Meta<typeof Button> = {
  title: 'Atoms/Button',
  component: Button,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered'
  },
  argTypes: {
    variant: {
      control: 'select',
      options: ['primary', 'secondary', 'ghost', 'danger']
    },
    size: {
      control: 'select',
      options: ['sm', 'md', 'lg']
    }
  }
}

export default meta
type Story = StoryObj<typeof Button>

export const Primary: Story = {
  args: { children: 'Primary Button', variant: 'primary' }
}

export const Secondary: Story = {
  args: { children: 'Secondary Button', variant: 'secondary' }
}

export const Ghost: Story = {
  args: { children: 'Ghost Button', variant: 'ghost' }
}

export const Danger: Story = {
  args: { children: 'Delete', variant: 'danger' }
}

export const Small: Story = {
  args: { children: 'Small', size: 'sm' }
}

export const Large: Story = {
  args: { children: 'Let\'s start →', size: 'lg' }
}

export const Disabled: Story = {
  args: { children: 'Disabled', disabled: true }
}

export const FullWidth: Story = {
  args: { children: 'Full Width Button', fullWidth: true },
  decorators: [(Story) => <div style={{ width: 300 }}><Story /></div>]
}

export const WithIcon: Story = {
  args: {
    children: (
      <>
        <Plus size={16} />
        New Chat
      </>
    )
  }
}

export const AllVariants: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {['primary', 'secondary', 'ghost', 'danger'].map((v) => (
        <div key={v} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Button variant={v as 'primary'} size="sm">{v} sm</Button>
          <Button variant={v as 'primary'} size="md">{v} md</Button>
          <Button variant={v as 'primary'} size="lg">{v} lg</Button>
          <Button variant={v as 'primary'} disabled>disabled</Button>
        </div>
      ))}
    </div>
  )
}
