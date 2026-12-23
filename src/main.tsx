import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/noto-sans-georgian/index.css'
import './styles.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import { queryClient } from './api/queryClient.ts'
import { App } from './App.tsx'
import { I18nProvider } from './i18n/i18n.tsx'

registerSW()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
)
