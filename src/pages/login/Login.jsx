import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleAuthProvider, createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, updateProfile } from "firebase/auth";
import { Eye, EyeOff } from 'lucide-react';
import { auth, db } from '../../firebase';
import { doc, setDoc, serverTimestamp, collection, query, where, getDocs } from "firebase/firestore";
import { compressImage } from "../../utils/compressImage";
import { isValidEmail, isValidName, isStrongPassword, passwordError } from "../../utils/validation";
import './../styles/login.css';

const Login = () => {
    const [email, setEmail] = useState('');
    const [isRegistering, setIsRegistering] = useState(true);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [phone, setPhone] = useState('');
    const [countryCode, setCountryCode] = useState('+243');
    const [profileName, setProfileName] = useState('');
    const [photoFile, setPhotoFile] = useState(null);
    const [showPassword, setShowPassword] = useState(false);
    const navigate = useNavigate();

    const handleAccountSubmit = async (e) => {
        e.preventDefault();
        setError('');
        const normalizedEmail = email.trim().toLowerCase();
        if (isRegistering && !isValidName(profileName)) {
            setError('Veuillez saisir un nom valide (lettres, espaces, apostrophe ou tiret).');
            return;
        }
        if (!isValidEmail(normalizedEmail)) {
            setError('Veuillez saisir une adresse e-mail valide.');
            return;
        }
        if (isRegistering && !isStrongPassword(formData.password)) {
            setError(passwordError);
            return;
        }
        if (isRegistering) {
            const existingAccountQuery = query(collection(db, 'accounts'), where('email', '==', normalizedEmail));
            const existing = await getDocs(existingAccountQuery);
            if (!existing.empty) {
                setError('Ce compte existe déjà. Connectez-vous ou utilisez un autre e-mail.');
                setLoading(false);
                return;
            }
        }
        const normalizedPhone = phone.replace(/\D/g, '').replace(/^0+/, '');
        if (isRegistering && (normalizedPhone.length < 8 || normalizedPhone.length > 12)) {
            setError('Veuillez saisir un numéro valide sans le 0 initial.');
            return;
        }
        setLoading(true);
        try {
            const result = isRegistering
                ? await createUserWithEmailAndPassword(auth, normalizedEmail, formData.password)
                : await signInWithEmailAndPassword(auth, normalizedEmail, formData.password);
            if (isRegistering) {
                const fullPhone = `${countryCode}${normalizedPhone}`;
                const photoURL = photoFile ? await compressImage(photoFile, 720, 0.7) : '';
                const userName = profileName.trim();
                await updateProfile(result.user, { displayName: userName, photoURL: photoURL || null });
                await setDoc(doc(db, 'users', result.user.uid), { uid: result.user.uid, name: userName, email: normalizedEmail, phone: fullPhone, photoURL, contacts: [], role: 'client', createdAt: serverTimestamp(), accountType: 'client' }, { merge: true });
                await setDoc(doc(db, 'accounts', result.user.uid), { uid: result.user.uid, name: userName, email: normalizedEmail, role: 'client', accountType: 'client', createdAt: serverTimestamp(), source: 'client-signup' }, { merge: true });
            }
            navigate('/client', { replace: true });
        } catch (err) {
            console.error(err);
            setError(isRegistering ? 'Création impossible. Vérifiez l’e-mail et le mot de passe.' : 'E-mail ou mot de passe incorrect.');
        } finally {
            setLoading(false);
        }
    };
    const [formData, setFormData] = useState({ password: '' });

    const handleGoogleLogin = async () => {
        setError('');
        try {
            const result = await signInWithPopup(auth, new GoogleAuthProvider());
            const userName = result.user.displayName || 'Utilisateur Google';
            await setDoc(doc(db, 'users', result.user.uid), { uid: result.user.uid, name: userName, email: result.user.email || '', photoURL: result.user.photoURL || '', contacts: [], role: 'client', createdAt: serverTimestamp(), accountType: 'client' }, { merge: true });
            await setDoc(doc(db, 'accounts', result.user.uid), { uid: result.user.uid, name: userName, email: result.user.email || '', role: 'client', accountType: 'client', createdAt: serverTimestamp(), source: 'google-signin' }, { merge: true });
            navigate('/client', { replace: true });
        } catch (err) {
            console.error(err);
            setError('Connexion Google impossible.');
        }
    };

    if (loading) {
        return <div className="login-container"><div className="login-box"><p>Vérification en cours...</p></div></div>;
    }

    return (
        <div className="login-container">
            <div className="login-box">
                <div className="login-header-row">
                    <h2>{isRegistering ? 'Créer un compte' : 'Connexion'}</h2>
                    <button type="button" className="close-btn" onClick={() => navigate('/', { replace: true })} aria-label="Retour à l'accueil">×</button>
                </div>
                <p>{isRegistering ? 'Créez votre compte pour commander.' : 'Connectez-vous pour accéder au shopping.'}</p>
                {error && <p className="error-message">{error}</p>}

                <div className="phone-login-section">
                    <h3>{isRegistering ? 'Client' : 'Compte existant'}</h3>
                    <form onSubmit={handleAccountSubmit} autoComplete="off">
                        {isRegistering && <div className="input-group"><label htmlFor="profile-name">Nom complet</label><input id="profile-name" value={profileName} onChange={e => setProfileName(e.target.value)} required autoComplete="off" /></div>}
                        <div className="input-group"><label htmlFor="email">E-mail</label><input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="off" /></div>
                        <div className="input-group"><label htmlFor="password">Mot de passe</label><div className="password-input-wrap"><input id="password" type={showPassword ? 'text' : 'password'} value={formData.password} onChange={e => setFormData({ password: e.target.value })} minLength="6" required autoComplete={isRegistering ? 'new-password' : 'current-password'} /><button type="button" className="password-toggle" onClick={() => setShowPassword(current => !current)} aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>{isRegistering && <small className="password-hint">6 caractères minimum : majuscule, minuscule, chiffre et symbole.</small>}</div>
                        {isRegistering && <div className="phone-row"><select value={countryCode} onChange={e => setCountryCode(e.target.value)} aria-label="Code pays"><option value="+243">🇨🇩 RDC (+243)</option><option value="+33">🇫🇷 France (+33)</option><option value="+32">🇧🇪 Belgique (+32)</option><option value="+1">🇺🇸 États-Unis (+1)</option><option value="+1">🇨🇦 Canada (+1)</option><option value="+44">🇬🇧 Royaume-Uni (+44)</option><option value="+49">🇩🇪 Allemagne (+49)</option><option value="+41">🇨🇭 Suisse (+41)</option><option value="+39">🇮🇹 Italie (+39)</option><option value="+34">🇪🇸 Espagne (+34)</option><option value="+351">🇵🇹 Portugal (+351)</option><option value="+212">🇲🇦 Maroc (+212)</option><option value="+213">🇩🇿 Algérie (+213)</option><option value="+221">🇸🇳 Sénégal (+221)</option><option value="+225">🇨🇮 Côte d’Ivoire (+225)</option><option value="+234">🇳🇬 Nigeria (+234)</option><option value="+254">🇰🇪 Kenya (+254)</option><option value="+27">🇿🇦 Afrique du Sud (+27)</option><option value="+91">🇮🇳 Inde (+91)</option><option value="+86">🇨🇳 Chine (+86)</option><option value="+81">🇯🇵 Japon (+81)</option><option value="+971">🇦🇪 Émirats arabes unis (+971)</option></select><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Numéro sans 0 initial" required autoComplete="tel" /></div>}
                        {isRegistering && <div className="input-group"><label htmlFor="profile-photo">Photo de profil</label><input id="profile-photo" type="file" accept="image/*" onChange={e => setPhotoFile(e.target.files[0] || null)} /></div>}
                        <button type="submit" className="login-btn" disabled={loading}>{loading ? 'Traitement...' : isRegistering ? 'Créer mon compte' : 'Connexion'}</button>
                    </form>
                    <button type="button" className="google-login-btn" onClick={handleGoogleLogin}>Continuer avec Google</button>
                    <button type="button" className="switch-auth-btn" onClick={() => setIsRegistering(current => !current)}>{isRegistering ? 'J’ai déjà un compte' : 'Créer un nouveau compte'}</button>
                </div>
            </div>
        </div>
    );
};
export default Login;

