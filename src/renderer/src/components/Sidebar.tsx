/** Left navigation sidebar with animated active indicator. */
import React from 'react'
import { NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Icon } from './Icons'

const links = [
  { to: '/', label: 'Dashboard', icon: Icon.Dashboard, end: true },
  { to: '/servers', label: 'Servers', icon: Icon.Servers },
  { to: '/create', label: 'New Server', icon: Icon.Plus },
  { to: '/console', label: 'Console', icon: Icon.Console },
  { to: '/players', label: 'Players', icon: Icon.Users },
  { to: '/content', label: 'Plugins & Mods', icon: Icon.Puzzle },
  { to: '/worlds', label: 'Worlds', icon: Icon.Globe },
  { to: '/files', label: 'Files', icon: Icon.Files },
  { to: '/config', label: 'Config', icon: Icon.Sliders },
  { to: '/scheduler', label: 'Scheduler', icon: Icon.Clock },
  { to: '/backups', label: 'Backups', icon: Icon.Backup },
  { to: '/logs', label: 'Logs', icon: Icon.List },
  { to: '/network', label: 'Network', icon: Icon.Network },
  { to: '/settings', label: 'Settings', icon: Icon.Settings }
]

export default function Sidebar(): React.ReactElement {
  return (
    <nav className="sidebar glass">
      <div className="sidebar-links">
        {links.map(({ to, label, icon: IconCmp, end }) => (
          <NavLink key={to} to={to} end={end} className="sidebar-link">
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active"
                    className="sidebar-active"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <IconCmp size={20} />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
      <div className="sidebar-footer text-dim">v0.1.0</div>
    </nav>
  )
}
