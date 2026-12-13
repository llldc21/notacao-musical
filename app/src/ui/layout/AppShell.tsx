import { NavLink, Outlet } from 'react-router-dom';
import { CloudBanner } from '../../features/account/CloudBanner';
import styles from './AppShell.module.css';

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Biblioteca', end: true },
  { to: '/setlists', label: 'Setlists' },
  { to: '/conta', label: 'Conta' },
];

export function AppShell() {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <NavLink to="/" className={styles.brand} aria-label="Cifras, início">
            <span className={styles.brandMark} aria-hidden="true">
              ♪
            </span>
            <span className={styles.brandName}>Cifras</span>
          </NavLink>

          <nav className={styles.nav} aria-label="Navegação principal">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  [styles.navLink, isActive ? styles.navLinkActive : '']
                    .filter(Boolean)
                    .join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <CloudBanner />

      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
