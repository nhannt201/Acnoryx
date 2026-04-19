import type { Meta, StoryObj } from '@storybook/react'
import { LanguageSelector } from './LanguageSelector'

const meta: Meta<typeof LanguageSelector> = {
  title: 'Molecules/LanguageSelector',
  component: LanguageSelector,
  tags: ['autodocs'],
  parameters: { layout: 'centered' }
}

export default meta
type Story = StoryObj<typeof LanguageSelector>

export const Default: Story = {}
