import { useState } from 'react';
import Dashboard, { type PageKey } from './pages/Dashboard';
import Login from './pages/Login';
import { useAuthStore } from './store/auth';

export default function App() {
  const user = useAuthStore((state) => state.user);
  const [history, setHistory] = useState<PageKey[]>(['dashboard']);
  const page = history[history.length - 1];

  function navigate(next: PageKey) {
    setHistory((current) =>
      current[current.length - 1] === next ? current : [...current, next],
    );
  }

  function goBack() {
    setHistory((current) => (current.length > 1 ? current.slice(0, -1) : current));
  }

  return user ? (
    <Dashboard
      page={page}
      onNavigate={navigate}
      onBack={goBack}
      canGoBack={history.length > 1}
    />
  ) : (
    <Login />
  );
}
