import { PRODUCT_NAME } from '@game/data';
import { Link } from '../router.tsx';

/** The name and the ways into the site. */
export function SiteHeader() {
  return (
    <header className="site-header">
      <Link to="/" className="wordmark">
        {PRODUCT_NAME}
      </Link>
      <nav aria-label="Main">
        <Link to="/learn">Learn</Link>
        <Link to="/play">Play</Link>
        <Link to="/online">Play online</Link>
        <Link to="/rules">Rules</Link>
      </nav>
    </header>
  );
}
