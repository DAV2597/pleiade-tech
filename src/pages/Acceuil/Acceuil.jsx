import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "../../firebase";
import { collection, getDocs, query, where } from "firebase/firestore";
import { auth } from "../../firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { ShieldCheck, Store, ShoppingBag, User, Lock, X, GraduationCap, MessageSquare, ShieldOff } from "lucide-react";
import { getDefaultAdminAccount } from "../../auth/defaultAccounts";
import "../styles/acceuil.css";

export default function Acceuil({ setAuthUser }) {
    const navigate = useNavigate();
    const [activeModal, setActiveModal] = useState(null); 
    const [formData, setFormData] = useState({ name: "", code: "", password: "" });
    const [toast, setToast] = useState({ show: false, message: '' });
    const [error, setError] = useState("");

    // --- NOUVEAU: Système de notifications "Toast" ---
    const showToast = (message) => {
        setToast({ show: true, message });
        setTimeout(() => {
            setToast({ show: false, message: '' });
        }, 3000);
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");

        if (activeModal === 'admin') {
            try {
                const defaultAccount = getDefaultAdminAccount(formData.name);
                let email = defaultAccount?.email;
                if (!email) {
                    const q = query(collection(db, "admins"), where("name", "==", formData.name.toLowerCase()));
                    const adminSnapshot = await getDocs(q);
                    if (adminSnapshot.empty || !adminSnapshot.docs[0].data().email) {
                        setError("Accès Admin refusé : compte Firebase introuvable.");
                        return;
                    }
                    email = adminSnapshot.docs[0].data().email;
                }

                const account = await signInWithEmailAndPassword(auth, email, formData.password);
                const token = await account.user.getIdTokenResult(true);
                if (token.claims.role !== 'admin') {
                    await auth.signOut();
                    setError("Ce compte n’a pas le rôle administrateur dans Firebase.");
                    return;
                }
                const user = { role: 'admin', name: account.user.displayName || defaultAccount?.name || formData.name, uid: account.user.uid, photoURL: account.user.photoURL || '' };
                localStorage.setItem("user", JSON.stringify(user));
                setAuthUser(user);
                setActiveModal(null);
                navigate('/admin');
            } catch (err) {
                setError(err.code === 'auth/invalid-credential' ? "Nom ou mot de passe incorrect." : "Erreur de connexion au serveur.");
            }
        } else {
            try {
                const snapshot = await getDocs(query(collection(db, "boutiques"), where("email", "==", formData.name.trim().toLowerCase())));
                
                if (!snapshot.empty) {
                    const storeData = snapshot.docs[0].data();
                    const account = await signInWithEmailAndPassword(auth, storeData.email, formData.password);
                    const token = await account.user.getIdTokenResult(true);
                    if (token.claims.role !== 'boutique' || token.claims.shopId !== snapshot.docs[0].id) {
                        await auth.signOut();
                        setError("Ce compte boutique n’est pas correctement authentifié dans Firebase.");
                        return;
                    }
                    const user = { role: 'boutique', name: storeData.name, id: snapshot.docs[0].id, uid: account.user.uid };
                    localStorage.setItem("user", JSON.stringify(user));
                    setAuthUser(user);
                    setActiveModal(null);
                    navigate('/boutique');
                } else {
                    setError("Identifiants boutique incorrects.");
                }
            } catch (err) {
                setError("Erreur de connexion au serveur.");
            }
        }
    };

    return (
        <div className="acceuil-container">
            {/* --- NOUVEAU: Conteneur pour les notifications Toast --- */}
            {toast.show && (
                <div className="toast-notification-acceuil show">
                    {toast.message}
                </div>
            )}

            <div className="hero-video-overlay"></div>
            <div className="content-box">
                <header className="premium-header">
                    <h1 className="logo-text">PLEIADE<span>PLATINUM</span></h1>
                    <p>Gestion d'écosystème commercial haute performance</p>
                </header>

                <div className="menu-grid">
                    <div className="menu-card admin" onClick={() => setActiveModal('admin')}>
                        <ShieldCheck size={40} strokeWidth={1} />
                        <span>ADMINISTRATION</span>
                    </div>
                    
                    <div className="menu-card boutique" onClick={() => setActiveModal('boutique')}>
                        <Store size={40} strokeWidth={1} />
                        <span>MES BOUTIQUES</span>
                    </div>

                    <div className="menu-card client" onClick={() => navigate('/client')}>
                        <ShoppingBag size={40} strokeWidth={1} />
                        <span>SHOPPING</span>
                    </div>

                    <div className="menu-card formation" onClick={() => navigate('/formation')}>
                        <GraduationCap size={40} strokeWidth={1} />
                        <span>ACADÉMIE PLEIADE</span>
                    </div>
                    <div className="menu-card" onClick={() => navigate('/messagerie')}>
                        <MessageSquare size={40} strokeWidth={1} />
                        <span>MESSAGERIE</span>
                    </div>

                    <div className="menu-card disabled" onClick={() => showToast('Ce module est en cours de développement.')}>
                        <ShieldOff size={40} strokeWidth={1} />
                        <span>PLEIADE SECURA</span>
                    </div>
                </div>

                <footer className="acceuil-footer">
                    <p>&copy; 2026 Pleiade Tech. Excellence & Innovation.</p>
                </footer>
            </div>

            {activeModal && (
                <div className="modal-overlay">
                    <div className="modal-card">
                        <button className="close-btn" onClick={() => setActiveModal(null)}><X /></button>
                        <h2>{activeModal === 'admin' ? 'Espace Admin' : 'Accès Boutique'}</h2>
                        {error && <p className="error-msg">{error}</p>}
                        
                        <form onSubmit={handleLogin} autoComplete="off">
                            <div className="input-box">
                                <User size={18} />
                                <input 
                                    type="text" placeholder="Nom d'utilisateur" required autoComplete="off"
                                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                                />
                            </div>
                            <div className="input-box">
                                <Lock size={18} />
                                <input 
                                    type="password" autoComplete="new-password"
                                    placeholder={activeModal === 'admin' ? "Code Secret" : "Mot de passe"} 
                                    required 
                                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                                />
                            </div>
                            <button type="submit" className="btn-submit">S'AUTHENTIFIER</button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}