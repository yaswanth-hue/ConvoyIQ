import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './controllers/AuthContext.jsx';
import LoginPage from './views/pages/LoginPage.jsx';
import TripsPage from './views/pages/TripsPage.jsx';
import TripPage from './views/pages/TripPage.jsx';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center muted">Loading…</div>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<Protected><TripsPage /></Protected>} />
      <Route path="/trip/:id" element={<Protected><TripPage /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
