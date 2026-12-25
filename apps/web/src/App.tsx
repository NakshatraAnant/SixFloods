import { LearnPage } from './learn/LearnPage.tsx';
import { OnlinePage, ROOM_ADDRESS } from './online/OnlinePage.tsx';
import { PlayPage } from './play/PlayPage.tsx';
import { usePath } from './router.tsx';
import { RuleDialog } from './rules/RuleDialog.tsx';
import { RulesPage } from './rules/RulesPage.tsx';
import { DeletePage } from './site/DeletePage.tsx';
import { HomePage } from './site/HomePage.tsx';

export function App() {
  return (
    <>
      <Page path={usePath()} />
      <RuleDialog />
    </>
  );
}

function Page({ path }: { path: string }) {
  if (path === '/play') return <PlayPage />;
  if (path === '/learn') return <LearnPage />;
  if (path === '/rules') return <RulesPage />;
  if (path === '/online' || path.startsWith(ROOM_ADDRESS)) return <OnlinePage path={path} />;
  if (path === '/delete-my-data') return <DeletePage />;
  return <HomePage />;
}
