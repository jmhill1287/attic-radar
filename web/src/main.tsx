import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { loadServerHome } from './lib/settings';
import './styles/base.css';
import './styles/shell.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // keep showing the last good data (with its age) while a refresh fails
      retry: 2,
      retryDelay: (attempt) => Math.min(30_000, 2_000 * 2 ** attempt),
      refetchOnWindowFocus: true,
      staleTime: 30_000,
    },
  },
});

registerSW({ immediate: true });
void loadServerHome();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
