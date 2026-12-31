import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, createHashRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { env } from '@/config/env';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { PageLoader } from '@/components/PageLoader';

const WorkbenchPage = lazy(() => import('@/pages/WorkbenchPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const CollectionsPage = lazy(() => import('@/pages/CollectionsPage'));
const StatsPage = lazy(() => import('@/pages/StatsPage'));
const GalleryPage = lazy(() => import('@/pages/GalleryPage'));
const EditorIndexPage = lazy(() => import('@/pages/EditorIndexPage'));
const EditorPage = lazy(() => import('@/pages/EditorPage'));
const GuidePage = lazy(() => import('@/pages/GuidePage'));
const GuideLauncherPage = lazy(() => import('@/pages/GuideLauncherPage'));
const IntegrationPage = lazy(() => import('@/pages/IntegrationPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

const S = (n: ReactNode) => <Suspense fallback={<PageLoader />}>{n}</Suspense>;

const routes: RouteObject[] = [
  { path: '/login', element: S(<LoginPage />) },
  { path: '/guide/:slug', element: S(<GuidePage />) },
  { path: '/c/:slug', element: S(<GuidePage collection />) },
  { path: '/gallery', element: S(<GalleryPage />) },
  {
    element: <RequireAuth />,
    children: [
      { path: '/', element: S(<WorkbenchPage />) },
      { path: '/settings', element: S(<SettingsPage />) },
      { path: '/collections', element: S(<CollectionsPage />) },
      { path: '/stats', element: S(<StatsPage />) },
      { path: '/editor', element: S(<EditorIndexPage />) },
      { path: '/editor/:sceneId', element: S(<EditorPage />) },
      { path: '/guide', element: S(<GuideLauncherPage />) },
      { path: '/integration', element: S(<IntegrationPage />) },
    ],
  },
  { path: '*', element: S(<NotFoundPage />) },
];

const basename = env.baseUrl.replace(/\/$/, '') || undefined;
const router = env.routerMode === 'hash' ? createHashRouter(routes) : createBrowserRouter(routes, { basename });

export default function App() {
  return <RouterProvider router={router} />;
}
