import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, createHashRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { env } from '@/config/env';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { PageLoader } from '@/components/PageLoader';
import { RouteError } from '@/components/ErrorFallback';

const WorkbenchPage = lazy(() => import('@/pages/WorkbenchPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const CollectionsPage = lazy(() => import('@/pages/CollectionsPage'));
const EditorIndexPage = lazy(() => import('@/pages/EditorIndexPage'));
const EditorPage = lazy(() => import('@/pages/EditorPage'));
const GuidePage = lazy(() => import('@/pages/GuidePage'));
const GuideLauncherPage = lazy(() => import('@/pages/GuideLauncherPage'));
const IntegrationPage = lazy(() => import('@/pages/IntegrationPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

const S = (n: ReactNode) => <Suspense fallback={<PageLoader />}>{n}</Suspense>;

const routes: RouteObject[] = [
  { path: '/login', element: S(<LoginPage />), errorElement: <RouteError /> },
  { path: '/guide/:slug', element: S(<GuidePage />), errorElement: <RouteError /> },
  { path: '/c/:slug', element: S(<GuidePage collection />), errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: S(<WorkbenchPage />) },
      { path: '/settings', element: S(<SettingsPage />) },
      { path: '/collections', element: S(<CollectionsPage />) },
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
