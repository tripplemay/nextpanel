'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Toaster } from 'sonner';
import { ConfirmProvider } from '@/components/ui/confirm';
import { TooltipProvider } from '@/components/ui/overlays';
import { ThemeProvider, useThemeMode } from '@/theme/ThemeContext';

function ThemedApp({ children }: { children: React.ReactNode }) {
  const { resolvedMode } = useThemeMode();
  return (
    <TooltipProvider>
      <ConfirmProvider>
        {children}
        <Toaster
          theme={resolvedMode}
          position="bottom-center"
          offset={20}
          mobileOffset={{ bottom: 76, left: 12, right: 12 }}
          closeButton
          toastOptions={{ className: 'np-toast', duration: 3500 }}
        />
      </ConfirmProvider>
    </TooltipProvider>
  );
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ThemedApp>{children}</ThemedApp>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
