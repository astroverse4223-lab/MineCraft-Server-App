/** Root application shell: title bar, sidebar, routed content, toasts.
 *  Pages are lazy-loaded so the initial bundle stays small. */
import React, { Suspense, lazy } from 'react'
import { Routes, Route } from 'react-router-dom'
import TitleBar from './components/TitleBar'
import Sidebar from './components/Sidebar'
import Toasts from './components/Toasts'
import ErrorBoundary from './components/ErrorBoundary'
import { Spinner } from './components/Shared'
import './styles/app.css'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Servers = lazy(() => import('./pages/Servers'))
const CreateServer = lazy(() => import('./pages/CreateServer'))
const Console = lazy(() => import('./pages/Console'))
const Files = lazy(() => import('./pages/Files'))
const Config = lazy(() => import('./pages/Config'))
const Players = lazy(() => import('./pages/Players'))
const Content = lazy(() => import('./pages/Content'))
const Worlds = lazy(() => import('./pages/Worlds'))
const Scheduler = lazy(() => import('./pages/Scheduler'))
const Backups = lazy(() => import('./pages/Backups'))
const Logs = lazy(() => import('./pages/Logs'))
const Network = lazy(() => import('./pages/Network'))
const Settings = lazy(() => import('./pages/Settings'))

function Loading(): React.ReactElement {
  return (
    <div style={{ display: 'grid', placeItems: 'center', height: '60vh' }}>
      <Spinner />
    </div>
  )
}

export default function App(): React.ReactElement {
  return (
    <div className="app-shell">
      <TitleBar />
      <div className="app-body">
        <Sidebar />
        <main className="app-content">
          <ErrorBoundary>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/servers" element={<Servers />} />
                <Route path="/create" element={<CreateServer />} />
                <Route path="/console" element={<Console />} />
                <Route path="/console/:id" element={<Console />} />
                <Route path="/players" element={<Players />} />
                <Route path="/content" element={<Content />} />
                <Route path="/worlds" element={<Worlds />} />
                <Route path="/files" element={<Files />} />
                <Route path="/config" element={<Config />} />
                <Route path="/scheduler" element={<Scheduler />} />
                <Route path="/backups" element={<Backups />} />
                <Route path="/logs" element={<Logs />} />
                <Route path="/network" element={<Network />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <Toasts />
    </div>
  )
}
