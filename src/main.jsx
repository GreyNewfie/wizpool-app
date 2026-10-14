import { lazy, Suspense } from 'react';
import './styles.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import Dashboard from './pages/DashboardPage';
import CreatePoolPage from './pages/CreatePoolPage.jsx';
import DraftPage from './pages/DraftPage.jsx';
import ChooseAssignmentMethodPage from './pages/ChooseAssignmentMethodPage.jsx';
import ChoosePlayerPage from './pages/ChoosePlayerPage.jsx';
import SendInvitesPage from './pages/SendInvitesPage.jsx';
import ErrorPage from './pages/ErrorPage.jsx';
import ChooseTeamsPage from './pages/ChooseTeamsPage.jsx';
import PoolPlayersPage from './pages/PoolPlayersPage.jsx';
import PoolPicksPage from './pages/PoolPicksPage.jsx';
import ManagePlayersPage from './pages/ManagePlayersPage.jsx';
import ReassignTeamsPage from './pages/ReassignTeamsPage.jsx';
import ThemeProvider from './context/ThemeContext.jsx';
import ChooseLeaguePage from './pages/ChooseLeaguePage.jsx';
import DeletePoolPage from './pages/DeletePoolPage.jsx';
import AboutPage from './pages/AboutPage.jsx';
import store from './state/store';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import ProtectedPoolRoute from './components/ProtectedPoolRoute.jsx';
import Loading from './components/Loading.jsx';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { ClerkProvider } from '@clerk/clerk-react';
import { Provider } from 'react-redux';
import AcceptInvitePage from './pages/AcceptInvitePage.jsx';
import LandingPage from './pages/LandingPage.jsx';

// Import publishable key
const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

if (!PUBLISHABLE_KEY) {
  throw new Error('Add your Clerk publishable key to the .env.local file');
}

const LiveDraftLobby = lazy(() => import('./pages/LiveDraftLobby.jsx'));
const LiveDraftPage = lazy(() => import('./pages/LiveDraftPage.jsx'));
const LiveDraftSettingsPage = lazy(
  () => import('./pages/LiveDraftSettingsPage.jsx'),
);
const PoolHomePage = lazy(() => import('./pages/PoolHomePage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const InvitePage = lazy(() => import('./pages/InvitePage.jsx'));

const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <LandingPage />,
      errorElement: <ErrorPage />,
    },
    {
      path: '/about',
      element: <AboutPage />,
      errorElement: <ErrorPage />,
    },
    {
      path: '/dashboard',
      element: <Dashboard />,
      errorElement: <ErrorPage />,
    },
    {
      path: '/choose-league',
      element: (
        <ProtectedRoute>
          <ChooseLeaguePage />
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/create-pool',
      element: (
        <ProtectedRoute>
          <CreatePoolPage />
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/choose-assignment-method',
      element: (
        <ProtectedRoute>
          <ChooseAssignmentMethodPage />
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/live-draft-settings',
      element: (
        <ProtectedRoute>
          <Suspense fallback={<Loading />}>
            <LiveDraftSettingsPage />
          </Suspense>
        </ProtectedRoute>
      ),
    },
    {
      path: '/choose-player',
      element: (
        <ProtectedRoute>
          <ChoosePlayerPage />
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/draft',
      element: (
        <ProtectedRoute>
          <DraftPage />
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/choose-teams/:id',
      element: (
        <ProtectedRoute>
          <ChooseTeamsPage />
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/send-invites/:poolId',
      element: (
        <ProtectedRoute>
          <SendInvitesPage />
        </ProtectedRoute>
      ),
    },
    {
      path: '/lobby/:poolId',
      element: (
        <ProtectedRoute>
          <Suspense fallback={<Loading />}>
            <LiveDraftLobby />
          </Suspense>
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/live-draft/:poolId',
      element: (
        <ProtectedRoute>
          <Suspense fallback={<Loading />}>
            <LiveDraftPage />
          </Suspense>
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/pool-home',
      element: (
        <ProtectedPoolRoute>
          <Suspense fallback={<Loading />}>
            <PoolHomePage />
          </Suspense>
        </ProtectedPoolRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/pool-players',
      element: (
        <ProtectedPoolRoute>
          <PoolPlayersPage />
        </ProtectedPoolRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/pool-picks',
      element: (
        <ProtectedPoolRoute>
          <PoolPicksPage />
        </ProtectedPoolRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/pool-settings',
      element: (
        <ProtectedPoolRoute>
          <Suspense fallback={<Loading />}>
            <SettingsPage />
          </Suspense>
        </ProtectedPoolRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/manage-players',
      element: (
        <ProtectedPoolRoute>
          <ManagePlayersPage />
        </ProtectedPoolRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/reassign-teams',
      element: (
        <ProtectedRoute>
          <ReassignTeamsPage />
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/delete-pool',
      element: (
        <ProtectedPoolRoute>
          <DeletePoolPage />
        </ProtectedPoolRoute>
      ),
      errorElement: <ErrorPage />,
    },
    {
      path: '/invite',
      element: (
        <ProtectedPoolRoute>
          <Suspense fallback={<Loading />}>
            <InvitePage />
          </Suspense>
        </ProtectedPoolRoute>
      ),
    },
    {
      path: '/accept-invite',
      element: <AcceptInvitePage />,
    },
  ],
  { basename: import.meta.env.BASE_URL },
);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ClerkProvider publishableKey={PUBLISHABLE_KEY}>
      <Provider store={store}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </Provider>
    </ClerkProvider>
  </React.StrictMode>,
);
