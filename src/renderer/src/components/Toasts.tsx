/** Toast notification stack rendered top-right. */
import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useUi } from '../store/ui'

const colors = {
  success: 'var(--success)',
  error: 'var(--danger)',
  info: 'var(--info)'
}

export default function Toasts(): React.ReactElement {
  const { toasts, dismiss } = useUi()
  return (
    <div className="toast-stack">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            className="toast glass"
            initial={{ opacity: 0, x: 40, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.9 }}
            onClick={() => dismiss(t.id)}
          >
            <span className="toast-bar" style={{ background: colors[t.kind] }} />
            <div>
              <div className="toast-title">{t.title}</div>
              {t.message && <div className="text-muted toast-msg">{t.message}</div>}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
