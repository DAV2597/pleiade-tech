import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "../../firebase";
import { collection, getDocs, query, where, updateDoc, doc, setDoc } from "firebase/firestore";
import { auth } from "../../firebase";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";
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

    const openLoginModal = (type) => {
        const storedUser = JSON.parse(localStorage.getItem('user') || 'null');
        if (storedUser?.role === 'admin') {
            navigate('/admin', { replace: true });
            return;
        }
        if (storedUser?.role === 'boutique') {
            navigate('/boutique', { replace: true });
            return;
        }
        if (storedUser?.role === 'client') {
            navigate('/client', { replace: true });
            return;
        }
        setActiveModal(type);
        setFormData({ name: '', code: '', password: '' });
        setError('');
    };

    const getFirebaseErrorMessage = (err, context) => {
        const messages = {
            'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
            'auth/user-not-found': 'Aucun compte Firebase ne correspond à cette boutique.',
            'auth/email-already-in-use': 'Un compte Firebase existe déjà avec cet e-mail. Utilisez son mot de passe.',
            'auth/weak-password': 'Le mot de passe doit contenir au moins 6 caractères.',
            'auth/operation-not-allowed': 'La connexion e-mail/mot de passe doit être activée dans Firebase Authentication.',
            'permission-denied': 'Accès Firestore refusé. Déployez les règles firestore.rules.',
            'failed-precondition': 'Firebase demande un index ou une configuration supplémentaire.'
        };
        return messages[err?.code] || `${context} (${err?.code || err?.message || 'erreur inconnue'})`;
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
                const adminDoc = await getDocs(query(collection(db, 'admins'), where('email', '==', email)));
                const isValidAdmin = token.claims.role === 'admin' || !adminDoc.empty;

                if (!isValidAdmin) {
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
                setError(getFirebaseErrorMessage(err, 'Connexion admin impossible'));
            }
        } else {
            try {
                const searchTerm = formData.name.trim().toLowerCase();
                const allShopsSnapshot = await getDocs(collection(db, "boutiques"));
                const matchedShop = allShopsSnapshot.docs.find((docSnap) => {
                    const data = docSnap.data();
                    const email = (data.email || '').toLowerCase();
                    const name = (data.name || '').toLowerCase();
                    return email === searchTerm || name === searchTerm || email.includes(searchTerm) || name.includes(searchTerm);
                });

                if (matchedShop) {
                    const shopRef = matchedShop.ref;
                    const shopId = matchedShop.id;
                    const storeData = matchedShop.data();
                    let account;
                    try {
                        account = await signInWithEmailAndPassword(auth, storeData.email, formData.password);
                    } catch (signInError) {
                        if (storeData.authUid || !['auth/user-not-found', 'auth/invalid-credential'].includes(signInError.code)) {
                            throw signInError;
                        }
                        account = await createUserWithEmailAndPassword(auth, storeData.email, formData.password);
                        await updateDoc(shopRef, { authUid: account.user.uid, cloudAccountCreated: false, fallbackAuthCreated: true });
                        await setDoc(doc(db, 'accounts', shopId), { authUid: account.user.uid, fallbackAuthCreated: true }, { merge: true });
                        storeData.authUid = account.user.uid;
                    }

                    if (!storeData.authUid || storeData.authUid !== account.user.uid) {
                        await updateDoc(shopRef, { authUid: account.user.uid, cloudAccountCreated: false, fallbackAuthCreated: true });
                        await setDoc(doc(db, 'accounts', shopId), { authUid: account.user.uid, fallbackAuthCreated: true }, { merge: true });
                        storeData.authUid = account.user.uid;
                    }

                    const token = await account.user.getIdTokenResult(true);
                    const hasCloudRole = token.claims.role === 'boutique' && token.claims.shopId === shopId;
                    const hasFallbackRole = !token.claims.role && storeData.authUid === account.user.uid;
                    if (!hasCloudRole && !hasFallbackRole && storeData.authUid !== account.user.uid) {
                        await auth.signOut();
                        setError("Ce compte boutique n’est pas correctement authentifié dans Firebase.");
                        return;
                    }
                    const user = { role: 'boutique', name: storeData.name, id: shopId, shopId, uid: account.user.uid };
                    localStorage.setItem("user", JSON.stringify(user));
                    setAuthUser(user);
                    setActiveModal(null);
                    navigate('/boutique');
                } else {
                    setError("Boutique introuvable. Vérifiez l’e-mail enregistré dans l’administration.");
                }
            } catch (err) {
                setError(getFirebaseErrorMessage(err, 'Connexion boutique impossible'));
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
                    <div className="menu-card admin" onClick={() => openLoginModal('admin')}>
                        <ShieldCheck size={40} strokeWidth={1} />
                        <span>ADMINISTRATION</span>
                    </div>
                    
                    <div className="menu-card boutique" onClick={() => openLoginModal('boutique')}>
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
                    <div className="menu-card disabled" onClick={() => showToast('La messagerie n’est pas disponible pour le moment.') }>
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
                                    type="text" placeholder={activeModal === 'admin' ? 'Nom admin' : 'Nom boutique'} required autoComplete="off"
                                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                                />
                            </div>
                            <div className="input-box">
                                <Lock size={18} />
                                <input 
                                    type="password" autoComplete="new-password"
                                    placeholder={activeModal === 'admin' ? "Mot de passe admin" : "Mot de passe boutique"} 
                                    required 
                                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                                />
                            </div>
                            <button type="submit" className="btn-submit">Connexion</button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}