import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="bg-dots grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <div className="text-6xl font-bold text-primary">404</div>
        <p className="mt-2 text-muted-foreground">页面不存在</p>
        <Button asChild className="mt-6"><Link to="/">回到总览</Link></Button>
      </div>
    </div>
  );
}
