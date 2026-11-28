import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import 'leaflet/dist/leaflet.css'
import './index.css'
import App from './App'
import { AppProvider } from './lib/store'

// Nothing on the site is copyable: block selection, the context menu and the
// browser's copy/drag shortcuts. Form fields still work for typing.
document.addEventListener('contextmenu', (event) => event.preventDefault())
document.addEventListener('copy', (event) => event.preventDefault())
document.addEventListener('dragstart', (event) => event.preventDefault())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </HashRouter>
  </StrictMode>,
)
