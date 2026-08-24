import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';

import Acceuil from './pages/Acceuil/Acceuil';
import Admin from './pages/admin/admin';
import Boutique from './pages/boutiques/boutique';
import Certificat from './pages/admin/Certificat'; 
import Formation from './Formation'; 
import Client from './pages/clients/client';
import Messagerie from './pages/messagerie/Messagerie';
import Login from './pages/login/Login';

function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        let storedUser = null;
        try {
          storedUser = JSON.parse(localStorage.getItem('user') || 'null');
        } catch {
          storedUser = null;
        }
        const token = await firebaseUser.getIdTokenResult();
        if (!token.claims.role) {
          localStorage.removeItem('user');
          setUser(null);
          setLoading(false);
          return;
        }
        setUser({
          ...firebaseUser,
          ...(storedUser || {}),
          uid: firebaseUser.uid,
          email: firebaseUser.email || storedUser?.email || '',
          role: token.claims.role,
          shopId: token.claims.shopId || storedUser?.shopId || ''
        });
      } else {
        localStorage.removeItem('user');
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    localStorage.removeItem('user');
    setUser(null);
    await auth.signOut();
    navigate('/', { replace: true });
  };
  
  if (loading) {
    return <div>Chargement...</div>;
  }

  return (
    <Routes>
      <Route path="/login" element={!user ? <Login /> : <Navigate to="/messagerie" />} />
      <Route path="/" element={<Acceuil setAuthUser={setUser} />} />
      <Route path="/client" element={<Client />} />
      <Route path="/admin" element={user?.role === 'admin' ? <Admin onLogout={handleLogout} /> : <Navigate to="/" replace />} />
      <Route path="/boutique" element={user?.role === 'boutique' ? <Boutique onLogout={handleLogout} user={user} /> : <Navigate to="/" replace />} />
      <Route path="/formation" element={<Formation user={user} />} />
      <Route path="/messagerie" element={user ? <Messagerie /> : <Navigate to="/login" />} />
      <Route path="/admin/certificat" element={user?.role === 'admin' ? <Admin onLogout={handleLogout} initialTab="certificats" /> : <Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;

