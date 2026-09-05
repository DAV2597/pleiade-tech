import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from './firebase';
import { collection, getDoc, getDocs, query, where, doc } from 'firebase/firestore';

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
        let role = token.claims.role || storedUser?.role || '';
        let shopId = token.claims.shopId || storedUser?.shopId || storedUser?.id || '';

        if (!role) {
          try {
            const [accountDoc, userDoc, accountByEmailSnapshot, adminSnapshot] = await Promise.all([
              getDoc(doc(db, 'accounts', firebaseUser.uid)),
              getDoc(doc(db, 'users', firebaseUser.uid)),
              firebaseUser.email ? getDocs(query(collection(db, 'accounts'), where('email', '==', firebaseUser.email))) : Promise.resolve({ docs: [] }),
              firebaseUser.email ? getDocs(query(collection(db, 'admins'), where('email', '==', firebaseUser.email))) : Promise.resolve({ docs: [] })
            ]);

            const account = accountDoc.exists() ? accountDoc.data() : accountByEmailSnapshot.docs[0]?.data();
            const user = userDoc.exists() ? userDoc.data() : null;
            role = account?.role || user?.role || role;
            shopId = account?.shopId || user?.shopId || shopId;

            if (!role && adminSnapshot.docs[0]?.data()) {
              role = 'admin';
            }
          } catch (error) {
            console.warn('Le profil Firestore est temporairement indisponible, utilisation de la session locale.', error);
          }
        }
        if (!role) {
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
          role,
          shopId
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
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'Arial, sans-serif', fontSize: '18px', color: '#f5d77a', background: '#050505' }}>Pleiade Tech</div>;
  }

  return (
    <Routes>
      <Route path="/login" element={!user ? <Login /> : <Navigate to={
        user.role === 'admin' ? '/admin' : user.role === 'boutique' ? '/boutique' : '/client'
      } replace />} />
      <Route
        path="/"
        element={
          user ? (
            <Navigate to={
              user.role === 'admin' ? '/admin' : user.role === 'boutique' ? '/boutique' : '/client'
            } replace />
          ) : (
            <Acceuil setAuthUser={setUser} />
          )
        }
      />
      <Route path="/client" element={user ? <Client /> : <Navigate to="/login" replace />} />
      <Route path="/admin" element={user?.role === 'admin' ? <Admin onLogout={handleLogout} /> : <Navigate to="/" replace />} />
      <Route path="/boutique" element={user?.role === 'boutique' ? <Boutique onLogout={handleLogout} user={user} /> : <Navigate to="/" replace />} />
      <Route path="/formation" element={<Formation user={user} />} />
      <Route path="/messagerie" element={<Navigate to="/" replace />} />
      <Route path="/admin/certificat" element={user?.role === 'admin' ? <Admin onLogout={handleLogout} initialTab="certificats" /> : <Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;

