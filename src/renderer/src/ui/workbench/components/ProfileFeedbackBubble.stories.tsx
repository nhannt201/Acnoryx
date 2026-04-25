import type { Meta } from '@storybook/react'
import { ProfileFeedbackBubble } from './ProfileFeedbackBubble'

const meta: Meta = {
  title: 'Atoms/ProfileFeedbackBubble',
  component: ProfileFeedbackBubble,
  parameters: { layout: 'centered' },
  args: { language: 'en' as any }
}

export default meta

const profiles = [
  { id: 'profile-1', label: 'Analytical / Conservative' },
  { id: 'profile-2', label: 'Fast Pragmatic' },
  { id: 'profile-3', label: 'Skeptical Critic' },
  { id: 'profile-4', label: 'Creative Systems Thinker' }
]

export const AllAgreed = {
  args: { profiles }
}

export const MixedFeedback = {
  args: { profiles: [
    { id: 'profile-1', label: 'Analytical / Conservative' },
    { id: 'profile-2', label: 'Fast Pragmatic' },
    { id: 'profile-3', label: 'Skeptical Critic' },
    { id: 'profile-4', label: 'Creative Systems Thinker' }
  ] }
}
