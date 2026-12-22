import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../src/App.jsx';
import { createQueryClient } from '../src/queryClient.js';

// Opens the whole app, with `extra` beside it. `address()` gives where the visitor is now.
export function renderApp(startAddress, extra) {
  const queryClient = createQueryClient();
  let location;

  function Watcher() {
    const current = useLocation();
    location = current;
    return null;
  }

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[startAddress]}>
        <App />
        <Watcher />
        {extra}
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { queryClient, address: () => location.pathname + location.search + location.hash };
}
