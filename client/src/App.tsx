import { useState } from 'react';
import Dashboard, { type PageKey } from './pages/Dashboard';
import Login from './pages/Login';
import { useAuthStore } from './store/auth';

export default function App() {
  const user = useAuthStore((state) => state.user);
  const [page, setPage] = useState<PageKey>('dashboard');
  return user ? <Dashboard page={page} onNavigate={setPage} /> : <Login />;
}
