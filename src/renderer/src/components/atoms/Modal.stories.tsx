import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'
import { Modal } from './Modal'
import { Button } from './Button'

const meta: Meta<typeof Modal> = {
  title: 'Atoms/Modal',
  component: Modal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered'
  }
}

export default meta
type Story = StoryObj<typeof Modal>

const ModalDemo = (args: { title: string; footer?: boolean }) => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open Modal</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={args.title}
        footer={
          args.footer ? (
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={() => setOpen(false)}>Save</Button>
            </>
          ) : undefined
        }
      >
        <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
          This is the modal content area. You can put any content here including forms,
          settings, or informational content.
        </p>
      </Modal>
    </>
  )
}

export const Default: Story = {
  render: () => <ModalDemo title="Modal Title" />
}

export const WithFooter: Story = {
  render: () => <ModalDemo title="Settings" footer />
}

export const SettingsModal: Story = {
  render: () => {
    const [open, setOpen] = useState(true)
    return (
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Settings"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => setOpen(false)}>Save changes</Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
            Modal content goes here. This modal has a rounded corner, a header, and a footer with action buttons.
          </p>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
            Click outside, press Escape, or use the × button to close.
          </p>
        </div>
      </Modal>
    )
  }
}
