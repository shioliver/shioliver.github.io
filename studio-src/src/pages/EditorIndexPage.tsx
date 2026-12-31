import { Navigate } from 'react-router-dom';
import { useScenes } from '@/hooks/api';
import { AppShell } from '@/components/layout/AppShell';
import { PageError, PageLoader } from '@/components/PageLoader';

export default function EditorIndexPage() {
  const q = useScenes();
  if (q.isLoading) return <AppShell><PageLoader /></AppShell>;
  if (q.isError) return <AppShell><PageError error={q.error} onRetry={() => q.refetch()} /></AppShell>;
  const first = q.data?.[0];
  if (first) return <Navigate to={`/editor/${first.id}`} replace />;
  return <Navigate to="/" replace />;
}
