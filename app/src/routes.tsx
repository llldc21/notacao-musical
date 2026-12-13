import { createHashRouter } from 'react-router-dom';
import { AppShell } from './ui/layout/AppShell';
import { AccountPage } from './features/account/AccountPage';
import { LibraryPage } from './features/library/LibraryPage';
import { EditorPage } from './features/editor/EditorPage';
import { installHistoryInterceptor } from './features/editor/historyLeaveGuard';
import { PerformancePage } from './features/performance/PerformancePage';
import { SetlistPage } from './features/setlist/SetlistPage';

// Precisa vir antes do createHashRouter: o router escuta popstate ao ser
// criado, e o editor so consegue bloquear voltar/avancar se vier primeiro.
installHistoryInterceptor();

/**
 * Hash router: funciona offline e ao abrir o app como arquivo/PWA
 * sem configurar fallback no servidor.
 */
export const router = createHashRouter([
  // Modo palco fica fora do AppShell: tela cheia, sem navegacao de edicao.
  { path: '/performance/:songId', element: <PerformancePage /> },
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <LibraryPage /> },
      { path: 'editor/:songId', element: <EditorPage /> },
      { path: 'setlists', element: <SetlistPage /> },
      { path: 'conta', element: <AccountPage /> },
      { path: '*', element: <LibraryPage /> },
    ],
  },
]);
