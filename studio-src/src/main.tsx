import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import App from './App';
import './index.css';
import { scheduleSync, syncNow } from '@/lib/sync';
import { onDirty } from '@/lib/projects';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 }, mutations: { retry: 0 } },
});

onDirty(scheduleSync);
window.addEventListener('ar-studio-dirty', scheduleSync);
window.addEventListener('ar-studio-synced', () => queryClient.invalidateQueries());
window.addEventListener('focus', () => syncNow('focus').catch(() => undefined));
syncNow('start').catch(() => undefined);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <App />
        <Toaster position="top-center" richColors closeButton />
      </TooltipProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
