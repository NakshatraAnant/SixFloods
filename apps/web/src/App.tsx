import { PlayPage } from './play/PlayPage.tsx';
import { usePath } from './router.tsx';
import { HomePage } from './site/HomePage.tsx';

export function App() {
  const path = usePath();
  if (path === '/play') return <PlayPage />;
  return <HomePage />;
}
