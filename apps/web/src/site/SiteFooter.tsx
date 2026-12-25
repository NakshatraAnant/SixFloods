import { PRODUCT_NAME, RULES } from '@game/data';
import { Link } from '../router.tsx';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>
        {PRODUCT_NAME} is a board game in development, and is looking for testers. Rules version {RULES.version}.
      </p>
      <nav aria-label="More">
        <Link to="/rules">Rulebook</Link>
        <Link to="/#host">Host a test game</Link>
        <Link to="/delete-my-data">Delete my data</Link>
      </nav>
    </footer>
  );
}
