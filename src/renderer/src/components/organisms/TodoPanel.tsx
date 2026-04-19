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
import type { TodoPlan, TodoItem as TodoItemType, TodoStatus, SubTodo } from '@/types'
import styles from './TodoPanel.module.css'

interface TodoPanelProps {
  plan: TodoPlan
}

export function TodoPanel({ plan }: TodoPanelProps) {
  const [collapsed, setCollapsed] = useState(false)
  const updateTodoPlan = useAppStore((s) => s.updateTodoPlan)
  const removeTodoPlan = useAppStore((s) => s.removeTodoPlan)

  const totalItems = plan.items.length
  const doneItems = plan.items.filter((i) => i.status === 'done').length
  const progress = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0

  const updateItemStatus = (itemId: string, status: TodoStatus) => {
    const items = plan.items.map((i) => (i.id === itemId ? { ...i, status } : i))
    updateTodoPlan(plan.id, { items })
  }

  const updateSubTodoStatus = (itemId: string, subId: string, status: TodoStatus) => {
    const items = plan.items.map((item) => {
      if (item.id !== itemId) return item
      const subTodos = item.subTodos.map((s) => (s.id === subId ? { ...s, status } : s))
      // Auto-complete parent if all subs done
      const allDone = subTodos.every((s) => s.status === 'done')
      return { ...item, subTodos, status: allDone ? 'done' as TodoStatus : item.status }
    })
    updateTodoPlan(plan.id, { items })
  }

  return (
    <div className={styles.panel}>
      <div className={styles.header} onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        <span className={styles.title}>{plan.title}</span>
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

      {!collapsed && (
        <div className={styles.items}>
          {plan.items.map((item) => (
            <TodoItemRow
              key={item.id}
              item={item}
              onStatusChange={(status) => updateItemStatus(item.id, status)}
              onSubStatusChange={(subId, status) => updateSubTodoStatus(item.id, subId, status)}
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

function TodoItemRow({
  item,
  onStatusChange,
  onSubStatusChange
}: {
  item: TodoItemType
  onStatusChange: (status: TodoStatus) => void
  onSubStatusChange: (subId: string, status: TodoStatus) => void
}) {
  const [expanded, setExpanded] = useState(item.status === 'in-progress')
  const hasSubs = item.subTodos.length > 0

  const cycleStatus = (current: TodoStatus): TodoStatus => {
    switch (current) {
      case 'pending': return 'in-progress'
      case 'in-progress': return 'done'
      case 'done': return 'pending'
      case 'error': return 'pending'
      default: return 'pending'
    }
  }

  return (
    <div className={`${styles.item} ${styles[`item_${item.status}`]}`}>
      <div className={styles.itemRow}>
        {hasSubs && (
          <button className={styles.expandBtn} onClick={() => setExpanded(!expanded)}>
            {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
        )}
        <button className={styles.statusBtn} onClick={() => onStatusChange(cycleStatus(item.status))}>
          <StatusIcon status={item.status} />
        </button>
        <span className={`${styles.itemTitle} ${item.status === 'done' ? styles.itemDone : ''}`}>
          {item.title}
        </span>
      </div>

      {hasSubs && expanded && (
        <div className={styles.subItems}>
          {item.subTodos.map((sub) => (
            <div key={sub.id} className={styles.subItem}>
              <button
                className={styles.statusBtn}
                onClick={() => onSubStatusChange(sub.id, cycleStatus(sub.status))}
              >
                <StatusIcon status={sub.status} />
              </button>
              <span className={`${styles.subTitle} ${sub.status === 'done' ? styles.itemDone : ''}`}>
                {sub.title}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
