import { RouterProvider } from 'react-router-dom';
import { CloudSyncProvider } from './features/account/CloudSyncContext';
import { router } from './routes';

export function App() {
  return (
    <CloudSyncProvider>
      <RouterProvider router={router} />
    </CloudSyncProvider>
  );
}
