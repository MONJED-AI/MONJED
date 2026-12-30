import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { AuthProvider } from "./lib/auth.jsx";
import { ThemeProvider } from "./lib/theme.jsx";
import { LanguageProvider } from "./lib/i18n.jsx";
import { NavLoadProvider } from "./components/PageLoader.jsx";
import AppLayout from "./components/AppLayout.jsx";
import CommandPalette from "./components/ui/CommandPalette.jsx";
import SecuritySessionGuard from "./components/SecuritySessionGuard.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Landing from "./pages/Landing.jsx";
import LoginPage from "./pages/Login.jsx";
import AboutPage from "./pages/About.jsx";
import ContactPage from "./pages/Contact.jsx";
import VolunteerAuthPage from "./pages/Volunteer.jsx";
import AdminLoginPage from "./pages/AdminLogin.jsx";
import NotFoundPage from "./pages/NotFound.jsx";

const MapPage = lazy(() => import("./pages/Map.jsx"));
const ReportPage = lazy(() => import("./pages/Report.jsx"));
const HelpPage = lazy(() => import("./pages/Help.jsx"));
const TrendsPage = lazy(() => import("./pages/Trends.jsx"));
const VolunteerDashboardPage = lazy(() => import("./pages/VolunteerDashboard.jsx"));
const AdminPage = lazy(() => import("./pages/Admin.jsx"));
const RescueRobotPage = lazy(() => import("./pages/RescueRobot.jsx"));

const MEMBER_ROLES = ["user", "citizen", "volunteer", "admin"];

function RouteFallback() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-sm text-slate">
      <div className="h-8 w-8 rounded-full border-2 border-amber/30 border-t-amber animate-spin" />
      <span>Loading MONJED module…</span>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
      <LanguageProvider>
      <AuthProvider>
        <NavLoadProvider>
          <CommandPalette />
          <SecuritySessionGuard />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/about" element={<AboutPage />} />

              <Route element={<ProtectedRoute role="volunteer" loginTo="/volunteer" />}>
                <Route
                  path="/volunteer/dashboard"
                  element={<VolunteerDashboardPage />}
                />
              </Route>
              <Route
                element={
                  <ProtectedRoute
                    role="admin"
                    loginTo="/volunteer"
                    loginState={{ mode: "staff" }}
                  />
                }
              >
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/admin/rescue-robot" element={<RescueRobotPage />} />
                <Route
                  path="/admin/simulation"
                  element={<Navigate to="/admin/rescue-robot" replace />}
                />
              </Route>

              <Route element={<AppLayout />}>
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/volunteer" element={<VolunteerAuthPage />} />
                <Route path="/admin/login" element={<AdminLoginPage />} />

                {/* Help is public (no login required) */}
                <Route path="/help" element={<HelpPage />} />

                <Route element={<ProtectedRoute roles={MEMBER_ROLES} />}>
                  <Route path="/map" element={<MapPage />} />
                  <Route path="/report" element={<ReportPage />} />
                  <Route path="/trends" element={<TrendsPage />} />
                </Route>

                {/* Legacy fleet-map sim & direct rescue-robot link */}
                <Route
                  path="/simulation"
                  element={<Navigate to="/admin/rescue-robot" replace />}
                />
                <Route
                  path="/rescue-robot"
                  element={<Navigate to="/admin/rescue-robot" replace />}
                />

                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Suspense>
        </NavLoadProvider>
      </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
    </MotionConfig>
  );
}