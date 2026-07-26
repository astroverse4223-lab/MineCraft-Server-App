/** Small shared presentational helpers used across pages. */
import React from 'react'
import { motion } from 'framer-motion'

export function StatusBadge({ status }: { status: string }): React.ReactElement {
  const cls = `badge badge-${status}`
  return (
    <span className={cls}>
      <span className="badge-dot" style={{ background: 'currentColor' }} />
      {status}
    </span>
  )
}

export function StatCard(props: {
  label: string
  value: React.ReactNode
  icon: React.ReactNode
  percent?: number
  sub?: string
}): React.ReactElement {
  const { label, value, icon, percent, sub } = props
  return (
    <motion.div
      className="card stat-card"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="stat-head">
        <span className="stat-label">{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      {percent !== undefined && (
        <div className="progress">
          <div className="progress-fill" style={{ width: `${Math.min(percent, 100)}%` }} />
        </div>
      )}
      {sub && <div className="stat-label">{sub}</div>}
    </motion.div>
  )
}

export function PageHeader(props: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}): React.ReactElement {
  return (
    <div className="page-header">
      <div>
        <div className="page-title">{props.title}</div>
        {props.subtitle && <div className="page-subtitle">{props.subtitle}</div>}
      </div>
      {props.actions}
    </div>
  )
}

export function Spinner(): React.ReactElement {
  return <span className="spinner" />
}

export function ServerSelect(props: {
  servers: { id: number; name: string }[]
  value: number | null
  onChange: (id: number) => void
}): React.ReactElement {
  return (
    <select
      className="select"
      style={{ maxWidth: 240 }}
      value={props.value ?? ''}
      onChange={(e) => props.onChange(Number(e.target.value))}
    >
      {props.servers.length === 0 && <option>No servers</option>}
      {props.servers.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  )
}
