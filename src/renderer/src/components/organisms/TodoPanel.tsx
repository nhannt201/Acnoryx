import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Circle,
  CheckCircle2,
  Loader2,
  AlertCircle,
  X
} from 'lucide-react'
import { useAppStore } from '@/stores/appStore'
import type { Plan, PlanItem, TodoStatus } from '@/types'
import styles from './TodoPanel.module.css'

interface TodoPanelProps {
  plan: Plan
}

export function TodoPanel({ plan }: TodoPanelProps) {
  const [collapsed, setCollapsed] = useState(false)
  const updateTodoPlan = useAppStore((s) => s.updateTodoPlan)
  const removeTodoPlan = useAppStore((s) => s.removeTodoPlan)

  const countItems = (items: PlanItem[]): { total: number; done: number; inProgress: number; error: number; parallel: number } =>
    items.reduce((acc, item) => {
      const next = {
        total: acc.total,
        done: acc.done,
        inProgress: acc.inProgress,
        error: acc.error,
        parallel: acc.parallel + (item.parallel ? 1 : 0)
      }
      if (item.children.length > 0) {
        const sub = countItems(item.children)
        return {
          total: next.total + sub.total,
          done: next.done + sub.done,
          inProgress: next.inProgress + sub.inProgress + (item.status === 'in-progress' ? 1 : 0),
          error: next.error + sub.error + (item.status === 'error' ? 1 : 0),
          parallel: next.parallel + sub.parallel
        }
      }
      return {
        total: next.total + 1,
        done: next.done + (item.status === 'done' ? 1 : 0),
        inProgress: next.inProgress + (item.status === 'in-progress' ? 1 : 0),
        error: next.error + (item.status === 'error' ? 1 : 0),
        parallel: next.parallel
      }
    }, { total: 0, done: 0, inProgress: 0, error: 0, parallel: 0 })

  const { total, done, inProgress, error, parallel } = countItems(plan.items)
  const progress = total > 0 ? Math.round((done / total) * 100) : 0

  const isPlanComplete = (items: PlanItem[]) => {
    const counts = countItems(items)
    return counts.total > 0 && counts.done === counts.total
  }

  // Recursively update an item's status by id
  const updateItemStatus = (itemId: string, status: TodoStatus) => {
    const update = (items: PlanItem[]): PlanItem[] =>
      items.map((item) => {
        if (item.id === itemId) return { ...item, status }
        if (item.children.length > 0) {
          const newChildren = update(item.children)
          // Auto-complete parent if all children done
          const allDone = newChildren.every((c) => c.status === 'done')
          return { ...item, children: newChildren, ...(allDone && item.children !== newChildren ? { status: 'done' as TodoStatus } : {}) }
        }
        return item
      })
    const updatedItems = update(plan.items)
    updateTodoPlan(plan.id, { items: updatedItems, completed: isPlanComplete(updatedItems) })
  }

  return (
    <div className={styles.panel}>
      <div className={styles.header} onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        <span className={styles.title}>{plan.title}</span>
        {plan.completed && <CheckCircle2 size={14} className={styles.iconDone} />}
        <span className={styles.progress}>{progress}%</span>
        <div className={styles.progressBar}>
          <div className={styles.progressFill} style={{ width: `${progress}%` }} />
        </div>
        <button
          className={styles.closeBtn}
          onClick={(e) => { e.stopPropagation(); removeTodoPlan(plan.id) }}
        >
          <X size={12} />
        </button>
      </div>

      <div className={styles.metaRow}>
        <span className={styles.metaChip}>{done}/{total} done</span>
        {inProgress > 0 && <span className={styles.metaChip}>{inProgress} active</span>}
        {error > 0 && <span className={`${styles.metaChip} ${styles.metaChipError}`}>{error} blocked</span>}
        {parallel > 0 && <span className={styles.metaChip}>parallel {parallel}</span>}
        {plan.revision ? <span className={styles.metaChip}>rev {plan.revision}</span> : null}
      </div>

      {plan.revisionReason && !collapsed && (
        <div className={styles.revisionNote}>{plan.revisionReason}</div>
      )}

      {!collapsed && (
        <div className={styles.items}>
          {plan.items.map((item) => (
            <PlanItemRow
              key={item.id}
              item={item}
              depth={0}
              onStatusChange={updateItemStatus}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function StatusIcon({ status }: { status: TodoStatus }) {
  switch (status) {
    case 'done':
      return <CheckCircle2 size={14} className={styles.iconDone} />
    case 'in-progress':
      return <Loader2 size={14} className={styles.iconProgress} />
    case 'error':
      return <AlertCircle size={14} className={styles.iconError} />
    default:
      return <Circle size={14} className={styles.iconPending} />
  }
}

const cycleStatus = (current: TodoStatus): TodoStatus => {
  switch (current) {
    case 'pending': return 'in-progress'
    case 'in-progress': return 'done'
    case 'done': return 'pending'
    case 'error': return 'pending'
    default: return 'pending'
  }
}

function PlanItemRow({
  item,
  depth,
  onStatusChange
}: {
  item: PlanItem
  depth: number
  onStatusChange: (itemId: string, status: TodoStatus) => void
}) {
  const [expanded, setExpanded] = useState(item.status === 'in-progress' || depth === 0)
  const hasChildren = item.children.length > 0

  return (
    <div className={`${styles.item} ${styles[`item_${item.status}`]}`} style={{ paddingLeft: `${depth * 16}px` }}>
      <div className={styles.itemRow}>
        {hasChildren && (
          <button className={styles.expandBtn} onClick={() => setExpanded(!expanded)}>
            {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
        )}
        <button className={styles.statusBtn} onClick={() => onStatusChange(item.id, cycleStatus(item.status))}>
          <StatusIcon status={item.status} />
        </button>
        <span className={`${styles.itemTitle} ${item.status === 'done' ? styles.itemDone : ''}`}>
          {item.title}
        </span>
        {item.parallel && <span className={styles.parallelBadge}>parallel</span>}
        {hasChildren && <span className={styles.childCount}>{item.children.length}</span>}
      </div>

      {item.statusMessage && (
        <div className={styles.statusMsg}>{item.statusMessage}</div>
      )}

      {hasChildren && expanded && (
        <div className={styles.subItems}>
          {item.children.map((child) => (
            <PlanItemRow
              key={child.id}
              item={child}
              depth={depth + 1}
              onStatusChange={onStatusChange}
            />
          ))}
        </div>
      )}
    </div>
  )
}
