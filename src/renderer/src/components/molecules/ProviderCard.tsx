import { Check } from 'lucide-react'
import styles from './ProviderCard.module.css'

interface ProviderCardProps {
  name: string
  description: string
  icon: React.ReactNode
  selected: boolean
  status: 'idle' | 'scanning' | 'detected' | 'not-detected'
  onClick: () => void
}

export function ProviderCard({ name, description, icon, selected, status, onClick }: ProviderCardProps) {
  return (
    <div
      className={`${styles.card} ${selected ? styles.selected : ''}`}
      onClick={onClick}
    >
      <div className={styles.iconWrapper}>{icon}</div>
      <div className={styles.info}>
        <span className={styles.name}>{name}</span>
        <span className={styles.description}>{description}</span>
      </div>
      <div className={styles.status}>
        {status === 'scanning' && <span className={styles.scanning}>●</span>}
        {status === 'detected' && <Check size={16} className={styles.detected} />}
        {status === 'not-detected' && <span className={styles.notDetected}>–</span>}
      </div>
      {selected && <div className={styles.checkmark}><Check size={14} /></div>}
    </div>
  )
}
