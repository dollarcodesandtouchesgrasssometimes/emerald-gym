import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { listenForInstallPrompt, lockZoomWhenInstalled } from './features/pwa'
import { startAuth } from './services/auth'

// Real backend only: restore the session and load the signed-in user's data.
startAuth()
listenForInstallPrompt()
lockZoomWhenInstalled()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
