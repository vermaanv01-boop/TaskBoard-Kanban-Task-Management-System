import { useState } from 'react';
import { useAuth } from './context/AuthContext.jsx';
import Header from './components/Header.jsx';
import AuthPage from './components/AuthPage.jsx';
import BoardList from './components/BoardList.jsx';
import BoardView from './components/BoardView.jsx';

export default function App() {
  const { user, loading } = useAuth();
  const [activeBoardId, setActiveBoardId] = useState(null);

  if (loading) {
    return (
      <div className="splash">
        <div className="brand-mark large" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <p>Loading TaskBoard…</p>
      </div>
    );
  }

  if (!user) return <AuthPage />;

  return (
    <div className="app-shell">
      <Header onGoHome={() => setActiveBoardId(null)} />
      {activeBoardId ? (
        <BoardView boardId={activeBoardId} onBack={() => setActiveBoardId(null)} />
      ) : (
        <BoardList onOpen={setActiveBoardId} />
      )}
    </div>
  );
}
