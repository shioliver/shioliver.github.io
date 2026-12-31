import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { env } from '@/config/env';
import { useAuthStore } from '@/stores/auth';

export function RequireAuth() {
  const token = useAuthStore((s) => s.token);
  const loc = useLocation();
  if (env.authRequired && !token) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <Outlet />;
}
