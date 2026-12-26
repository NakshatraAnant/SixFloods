import { lazy, Suspense } from 'react';
import { LearnPage } from './learn/LearnPage.tsx';
import { OnlinePage, ROOM_ADDRESS } from './online/OnlinePage.tsx';
import { PlayPage } from './play/PlayPage.tsx';
import { usePath } from './router.tsx';
import { RULEBOOK } from './rules/address.ts';
import { RuleDialog } from './rules/RuleDialog.tsx';
import { RulesPage } from './rules/RulesPage.tsx';
import { DeletePage } from './site/DeletePage.tsx';
import { HomePage } from './site/HomePage.tsx';

/** Only the founder opens it, so visitors never load it. */
const StudioPage = lazy(() => import('./studio/StudioPage.tsx'));
const STUDIO = '/studio';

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
  if (path === RULEBOOK) return <RulesPage />;
  if (path === '/online' || path.startsWith(ROOM_ADDRESS)) return <OnlinePage path={path} />;
  if (path === '/delete-my-data') return <DeletePage />;
  if (path === STUDIO || path.startsWith(`${STUDIO}/`))
    return (
      <Suspense fallback={<p className="opening">Opening the studio</p>}>
        <StudioPage path={path.slice(STUDIO.length + 1)} />
      </Suspense>
    );
  return <HomePage />;
}
