import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router-dom";
import "@fontsource-variable/manrope";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import { AuthProvider } from "./auth";
import { AdminPage, ProviderPage } from "./dashboard";
import { LoginPage } from "./login";
import { BrowsePage, LandingPage, PublicLayout } from "./public";
import "./styles.css";

function ScrollOnNavigation() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ScrollOnNavigation />
      <AuthProvider>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<LandingPage />} />
            <Route path="food" element={<BrowsePage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="*" element={<main className="public-width browse-page"><h1>Page not found</h1><Link to="/food">Browse available food</Link></main>} />
          </Route>
          <Route path="provider" element={<ProviderPage />} />
          <Route path="admin" element={<AdminPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
