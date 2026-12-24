import { Routes, Route, Navigate, NavLink, Link } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Predict from './pages/Predict.jsx';
import { Login, Register } from './pages/AuthPages.jsx';
import Account from './pages/Account.jsx';

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <p className="muted center" role="status">Loading…</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user, logout } = useAuth();
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="nav">
        <Link to="/" className="brand"><span aria-hidden="true">🌦</span> WeatherMind</Link>
        <nav aria-label="Main">
          <NavLink to="/" end>Predict</NavLink>
          {user ? (
            <>
              <NavLink to="/account">My places</NavLink>
              <button className="link" onClick={logout}>Sign out</button>
            </>
          ) : (
            <>
              <NavLink to="/login">Sign in</NavLink>
              <NavLink to="/register" className="cta">Create account</NavLink>
            </>
          )}
        </nav>
      </header>
      <main id="main">
        <Routes>
          <Route path="/" element={<Predict />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/account" element={<Protected><Account /></Protected>} />
          <Route path="*" element={<p className="center muted">Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
      <footer className="foot">
        Data: Open-Meteo (forecast · ERA5 archive · CMIP6 climate models). Long-range results are climate outlooks, not day-specific forecasts.
      </footer>
    </>
  );
}
