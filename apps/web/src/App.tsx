import { OnlinePage, ROOM_ADDRESS } from './online/OnlinePage.tsx';
import { PlayPage } from './play/PlayPage.tsx';
import { usePath } from './router.tsx';
import { HomePage } from './site/HomePage.tsx';

export function App() {
  const path = usePath();
  if (path === '/play') return <PlayPage />;
  if (path === '/online' || path.startsWith(ROOM_ADDRESS)) return <OnlinePage path={path} />;
  return <HomePage />;
}
