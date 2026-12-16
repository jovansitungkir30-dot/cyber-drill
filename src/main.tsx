import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AppProvider } from './context/AppContext'
import { CtfProvider } from './context/CtfContext'
import { ToastProvider } from './components/ui/toast'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AppProvider>
          <CtfProvider>
            <App />
          </CtfProvider>
        </AppProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
)
