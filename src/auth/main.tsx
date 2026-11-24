import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AuthPage } from './AuthPage'
import '../fonts.css'
import './auth.css'
import '../logo.css'
import '../cookies'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthPage />
  </StrictMode>,
)
