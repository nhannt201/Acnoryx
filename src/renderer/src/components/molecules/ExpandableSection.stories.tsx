import { Brain, Globe, Wrench } from 'lucide-react'
import type { Meta, StoryObj } from '@storybook/react'
import { ExpandableSection } from './ExpandableSection'

const meta: Meta<typeof ExpandableSection> = {
  title: 'Molecules/ExpandableSection',
  component: ExpandableSection,
  tags: ['autodocs'],
  decorators: [(Story) => <div style={{ width: 680, padding: 16 }}><Story /></div>]
}

export default meta
type Story = StoryObj<typeof ExpandableSection>

export const ThinkingSection: Story = {
  args: {
    title: 'Thinking',
    description: 'Reasoning about how to split the request into focused agent calls.',
    status: 'running',
    tone: 'thinking',
    defaultExpanded: true,
    icon: <Brain size={14} />, 
    children: (
      <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
        First, identify whether this request needs planning, browsing, or direct execution.
        Then delegate to the specialist agent with the smallest safe tool scope.
      </div>
    )
  }
}

export const ExecutionTrace: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 12 }}>
      <ExpandableSection
        title="Execution Trace"
        description="2 of 3 steps complete"
        status="running"
        tone="execution"
        defaultExpanded={true}
        meta="AUTO"
      >
        <div style={{ display: 'grid', gap: 10 }}>
          <ExpandableSection
            title="Browser Agent"
            description="Searching for related framework migration notes"
            status="done"
            tone="execution"
            defaultExpanded={true}
            icon={<Globe size={14} />}
          >
            <div style={{ display: 'grid', gap: 8 }}>
              <ExpandableSection title="web_search" description="vite react storybook expandable section" status="done" tone="execution" defaultExpanded={false} icon={<Wrench size={14} />} />
              <ExpandableSection title="agent_summary" description="Condensed 3 source pages into one reusable summary" status="done" tone="execution" defaultExpanded={false} icon={<Wrench size={14} />} />
            </div>
          </ExpandableSection>
          <ExpandableSection
            title="Exec Agent"
            description="Preparing build verification"
            status="running"
            tone="execution"
            defaultExpanded={true}
            icon={<Wrench size={14} />}
          >
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
              Waiting for the current command batch to finish before the final response is emitted.
            </div>
          </ExpandableSection>
        </div>
      </ExpandableSection>
    </div>
  )
}