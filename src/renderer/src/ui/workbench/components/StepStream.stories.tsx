import type { Meta } from '@storybook/react'
import { StepStream } from './StepStream'

const meta: Meta = {
  title: 'Organisms/StepStream',
  component: StepStream,
  parameters: { layout: 'centered' },
  args: { steps: [], language: 'en' as any }
}

export default meta

const steps = [
  { id: 'st-1', workerId: 'human', title: 'Case created', summary: 'Human created a bounded case and initialized reusable workers.', status: 'done' as any, detail: '', createdAt: new Date().toISOString() },
  { id: 'st-2', workerId: 'capability-guard', title: 'Capability guard', summary: 'Capability guard accepted the model and context budget.', status: 'done' as any, toolId: 'guard-1', detail: 'budget: standard\nworking: 128000 tokens', artifacts: [], createdAt: new Date().toISOString() },
  { id: 'st-3', workerId: 'profile-1', title: 'Analytical review', summary: 'Profile A supports the current direction.', status: 'done' as any, detail: '', artifacts: [], createdAt: new Date().toISOString() },
  { id: 'st-4', workerId: 'consensus-manager', title: 'Consensus recorded', summary: '3/4 profiles agreed before execution.', status: 'done' as any, detail: '', artifacts: [], createdAt: new Date().toISOString() },
  { id: 'st-5', workerId: 'planner', title: 'Plan created', summary: 'Planner created the active plan and todo list.', status: 'done' as any, toolId: 'plan-1', detail: '', artifacts: ['/workspace/plan.json'], createdAt: new Date().toISOString() }
]

export const WithSteps = {
  args: { steps, language: 'en' as any }
}
