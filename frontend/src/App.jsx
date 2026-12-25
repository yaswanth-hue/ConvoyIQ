import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './controllers/AuthContext.jsx';
import LoginPage from './views/pages/LoginPage.jsx';
import SignupPage from './views/pages/SignupPage.jsx';
import TripsPage from './views/pages/TripsPage.jsx';
import CreateTripPage from './views/pages/CreateTripPage.jsx';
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
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/" element={<Protected><TripsPage /></Protected>} />
      <Route path="/trips/new" element={<Protected><CreateTripPage /></Protected>} />
      <Route path="/trip/:id" element={<Protected><TripPage /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}