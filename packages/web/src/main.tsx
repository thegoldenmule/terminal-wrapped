import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tailwind.css'
import './styles/globals.css'
import App from './App.tsx'
import { openStage } from './share/stage.ts'

const root = document.getElementById('root')!

// in the share section's hidden frame this page is the stage its slides are photographed on
if (window.frameElement?.hasAttribute('data-slide-stage')) {
  openStage(root)
} else {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
