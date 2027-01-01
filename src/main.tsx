import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { hasAuthCallback, isPublicPage } from './pages/public/weeklyContent'

const { pathname, search, hash } = window.location
const publicEntry = isPublicPage(pathname) && !(pathname === '/' && hasAuthCallback(search, hash))
const Root = publicEntry ? lazy(() => import('./pages/public/PublicApp')) : lazy(() => import('./App'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<div role="status" className="min-h-screen flex items-center justify-center text-sm text-green-800">Loading VivaSense…</div>}>
      <Root />
    </Suspense>
  </StrictMode>,
)
