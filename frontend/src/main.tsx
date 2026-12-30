import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import queryClient from './lib/queryClient';
import { AuthProvider } from './hooks/useAuth';
import { GoogleProvider } from './components/GoogleProvider';
import App from './App';
import '@fontsource-variable/outfit';
import '@fontsource-variable/manrope';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <GoogleProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </GoogleProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
);
