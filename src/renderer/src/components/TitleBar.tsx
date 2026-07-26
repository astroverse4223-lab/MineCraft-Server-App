/** Custom frameless window title bar with drag region and window controls. */
import React from 'react'

const controlStyle: React.CSSProperties = {
  width: 46,
  height: 32,
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer',
  color: 'var(--text-2)'
}

export default function TitleBar(): React.ReactElement {
  return (
    <div className="titlebar">
      <div className="titlebar-brand">
        <span className="titlebar-logo">⛏</span>
        <span className="titlebar-title">MineControl <b>Pro</b></span>
      </div>

      <div className="titlebar-controls">
        <div style={controlStyle} onClick={() => window.mcp?.window.minimize()} title="Minimize">
          <svg width="12" height="12" viewBox="0 0 12 12">
            <line x1="2" y1="6" x2="10" y2="6" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </div>
        <div style={controlStyle} onClick={() => window.mcp?.window.maximize()} title="Maximize">
          <svg width="12" height="12" viewBox="0 0 12 12">
            <rect x="2.5" y="2.5" width="7" height="7" stroke="currentColor" strokeWidth="1.2" fill="none" />
          </svg>
        </div>
        <div
          style={controlStyle}
          className="titlebar-close"
          onClick={() => window.mcp?.window.close()}
          title="Close"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <line x1="3" y1="3" x2="9" y2="9" stroke="currentColor" strokeWidth="1.4" />
            <line x1="9" y1="3" x2="3" y2="9" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </div>
      </div>
    </div>
  )
}
