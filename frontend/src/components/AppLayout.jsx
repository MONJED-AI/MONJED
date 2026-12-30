import { Outlet, Link, NavLink, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { LogIn, Search } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import MonjedLogo from "./MonjedLogo.jsx";
import BackNav from "./BackNav.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import LanguageSwitcher from "./LanguageSwitcher.jsx";
import UserProfileMenu from "./UserProfileMenu.jsx";
import { pageTransition, SPRING_SNAPPY } from "../lib/motion.js";
import { useLanguage } from "../lib/i18n.jsx";

const AUTH_PATHS = [
  "/login",
  "/volunteer",
  "/admin/login",
  "/about",
  "/contact",
];

/** Pages where the Map link should not appear in the navbar. */
const HIDE_MAP_PATHS = [
  "/login",
  "/volunteer",
  "/admin/login",
  "/about",
  "/contact",
];

function logoHome(session) {
  if (!session) return "/";
  if (session.role === "admin") return "/admin";
  if (session.role === "volunteer") return "/volunteer/dashboard";
  return "/map";
}

/** Public and member shell: logo left, tools centered, profile right. */
export default function AppLayout() {
  const { session, isSignedIn } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();

  const PUBLIC_NAV = [{ to: "/map", label: t.nav.map }];
  const MEMBER_NAV = [
    { to: "/report", label: t.nav.report },
    { to: "/trends", label: t.nav.trends },
    { to: "/help", label: t.nav.requestHelp },
  ];

  const onHelp = location.pathname.startsWith("/help");

  const hideMap = HIDE_MAP_PATHS.some(
    (p) =>
      location.pathname === p || location.pathname.startsWith(`${p}/`)
  );

  const showMemberLinks =
    isSignedIn &&
    (session?.role === "user" ||
      session?.role === "citizen" ||
      location.pathname.startsWith("/report") ||
      location.pathname.startsWith("/help") ||
      location.pathname.startsWith("/trends"));

  let navLinks = showMemberLinks
    ? [...PUBLIC_NAV, ...MEMBER_NAV]
    : [...PUBLIC_NAV];

  if (hideMap) {
    navLinks = navLinks.filter((l) => l.to !== "/map");
  }

  // Signed-out help page: keep focus on requesting help (no Map in nav)
  if (!isSignedIn && onHelp) {
    navLinks = navLinks.filter((l) => l.to !== "/map");
  }

  const hideAuthMenu = !isSignedIn && AUTH_PATHS.includes(location.pathname);
  const simpleSignIn = !isSignedIn && onHelp;

  return (
    <div className="min-h-screen bg-night text-bone flex flex-col">
      <header className="sticky top-0 z-40 border-b border-line bg-panel/90 backdrop-blur">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="relative grid grid-cols-[1fr_auto_1fr] items-center h-14 gap-2">
            <Link
              to={logoHome(session)}
              className="justify-self-start shrink-0"
              aria-label="MONJED"
            >
              <MonjedLogo size="sm" tone="dark" />
            </Link>

            <nav className="justify-self-center flex items-center gap-1 sm:gap-3 text-sm text-mist">
              {navLinks.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  className={({ isActive }) =>
                    `relative px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? "text-bone font-semibold"
                        : "hover:text-bone"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="app-nav-pill"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-lg bg-amber/12 border border-amber/30"
                        />
                      )}
                      <span className="relative z-10">{l.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            <div className="justify-self-end flex items-center gap-2 sm:gap-2.5">
              <LanguageSwitcher />
              <ThemeToggle />
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("monjed:open-command"))}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-line bg-night/40 px-3 py-1.5 text-[13px] font-medium text-slate hover:border-amber/50 hover:text-bone transition-colors duration-150 ease-monjed"
                aria-label="Open command palette"
              >
                <Search size={13} className="text-amber" />
                <span>{t.nav.command}</span>
                <kbd className="rounded bg-raised px-1.5 py-0.5 font-mono text-xs text-mist">⌘K</kbd>
              </button>
              {simpleSignIn ? (
                <Link
                  to="/login"
                  state={{ from: "/help" }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-night/30 px-3 py-1.5 text-sm font-medium text-bone hover:border-amber/40 transition-colors"
                >
                  <LogIn size={15} className="text-amber" />
                  {t.auth.signIn}
                </Link>
              ) : (
                !hideAuthMenu && <UserProfileMenu />
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-4">
          <BackNav />
        </div>
        <motion.div
          key={location.pathname}
          initial={pageTransition.initial}
          animate={pageTransition.animate}
        >
          <Outlet />
        </motion.div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[13px] text-slate">
          <span>{t.footer.appBottomLeft}</span>
          <span>{t.footer.appBottomRight}</span>
        </div>
      </footer>
    </div>
  );
}
