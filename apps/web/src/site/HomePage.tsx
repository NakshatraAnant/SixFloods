import { ONE_SENTENCE, PRODUCT_NAME } from '@game/data';
import { useTitle } from '../parts/hooks.ts';
import { Link } from '../router.tsx';
import { SiteHeader } from './SiteHeader.tsx';

export function HomePage() {
  useTitle(PRODUCT_NAME);
  return (
    <>
      <SiteHeader />
      <main className="home">
        <h1>{PRODUCT_NAME}</h1>
        <p>{ONE_SENTENCE}</p>
        <Link to="/play" className="button main">
          Play now
        </Link>
      </main>
    </>
  );
}
