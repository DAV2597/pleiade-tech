import React, { useState, useEffect, useRef } from "react";
import { db } from "../../firebase";
import { collection, onSnapshot, addDoc, doc, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp, query, orderBy, where, getDocs } from "firebase/firestore";
import { 
    Plus, Power, Trash2, LayoutDashboard, Store, Users, Menu, Pencil, Download, ShoppingBag, Search, CalendarDays, Bell, Send,
    BarChart3, ChevronLeft, ChevronRight, UserPlus, Clock, LogOut, Award, History,
    GraduationCap, User,
    TrendingUp, Activity, Shield, X, Building, Mail, KeyRound, Phone, MapPin, RefreshCw, MessageSquare, Star, Settings, Share2
} from "lucide-react";
import "../styles/admin.css";
import Certificat from "./Certificat";
import Formation from "../../Formation";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { auth } from "../../firebase";
import { getFunctions, httpsCallable } from "firebase/functions";
import { compressImage } from "../../utils/compressImage";
import { isValidEmail, isValidName, isStrongPassword, passwordError } from "../../utils/validation";

export default function Admin({ onLogout, initialTab = 'dashboard' }) {
    const [boutiques, setBoutiques] = useState([]);
    const [activeTab, setActiveTab] = useState(initialTab);
    const [showForm, setShowForm] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [currentTeamIndex, setCurrentTeamIndex] = useState(0);
    const [showRecruitModal, setShowRecruitModal] = useState(false);
    const [showProfileModal, setShowProfileModal] = useState(false);
    const [zoomedMember, setZoomedMember] = useState(null);
    const [editingAgent, setEditingAgent] = useState(null);
    const [subscriptionShop, setSubscriptionShop] = useState(null);
    const [subscriptionDays, setSubscriptionDays] = useState(1);
    const [editingShop, setEditingShop] = useState(null);
    const [orders, setOrders] = useState([]);
    const [orderPeriod, setOrderPeriod] = useState('all');
    const [orderSearch, setOrderSearch] = useState('');
    const [activityPeriod, setActivityPeriod] = useState('all');
    const [activitySearch, setActivitySearch] = useState('');
    const [notificationPermission, setNotificationPermission] = useState(() => window.Notification?.permission || 'default');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [totalUsers, setTotalUsers] = useState(null);
    
    // --- MODIFIÉ: Logique de notification persistante ---
    const NOTIF_SHOPS_KEY = 'pleiade_newShopCount';
    const NOTIF_TESTIMONIALS_KEY = 'pleiade_newTestimonialCount';
    const [newTestimonialCount, setNewTestimonialCount] = useState(() => parseInt(localStorage.getItem(NOTIF_TESTIMONIALS_KEY) || '0', 10));
    const [newShopCount, setNewShopCount] = useState(() => parseInt(localStorage.getItem(NOTIF_SHOPS_KEY) || '0', 10));

    const isInitialLoad = useRef({ testimonials: true, boutiques: true });
    const activeTabRef = useRef(activeTab);
    const ordersInitialLoad = useRef(true);

    const [newShop, setNewShop] = useState({ name: "", email: "", password: "", phone: "", address: "", img: null });
    const [newAdmin, setNewAdmin] = useState({ name: "", email: "", code: "", role: "Admin", image: null });
    const [imagePreview, setImagePreview] = useState(null);
    const [shopImagePreview, setShopImagePreview] = useState(null);
    const [testimonials, setTestimonials] = useState([]);
    const [testimonialReplies, setTestimonialReplies] = useState({});
    
    // Profile Update State
    const storedUser = JSON.parse(localStorage.getItem("user") || "null");
    const currentAdmin = storedUser?.name || "Admin Principal";
    const [profileData, setProfileData] = useState({ name: currentAdmin, code: "", newName: currentAdmin, image: null });
    const [profileImagePreview, setProfileImagePreview] = useState(null);
    
    // --- NOUVEAU: Liste statique des Super Admins pour le carousel ---
    const SUPER_ADMINS = [
        { id: 'super_david', name: "Dev shilla", role: "Admin", img: "../PXL_20260430_160706369.PORTRAIT~2.jpg" },
        { id: 'super_toussaint', name: "Toussaint Anderson", role: "Admin", img: "../toussaint.jpg"},
        { id: 'super_ben', name: "Ir Ben", role: "Admin", img: "../ben.jpg"},
        { id: 'super_obed', name: "Agisha Obed", role: "Admin", img: "../obed1.jpg"},
        { id: 'super_benite', name: "Benite Shamamba", role: "Admin", img: "../benite.jpg"},
        { id: 'super_mustboys', name: "Ir Jean-jacques", role: "Admin", img: "../18d138527734460189ef3c0938e4cefe.jpg" },
        { id: 'super_aseri', name: "Ir aseri", role: "Admin", img: "../180330e426664b2a9d27c3a4432c22a7.jpg"}
    ];

    const [equipe, setEquipe] = useState([]);
    const displayedMember = equipe[currentTeamIndex] || equipe[0] || null;
    const currentMember = equipe.find(member =>
        member.name?.toLowerCase() === currentAdmin.toLowerCase() ||
        member.displayName?.toLowerCase() === currentAdmin.toLowerCase()
    ) || equipe.find(member => ({
        david: 'super_david', toussaint: 'super_toussaint', ben: 'super_ben',
        obed: 'super_obed', benite: 'super_benite', jean: 'super_mustboys', aseri: 'super_aseri'
    })[currentAdmin.toLowerCase()] === member.id);

    useEffect(() => {
        const loadUserStats = async () => {
            try {
                const [usersSnap, adminsSnap, shopsSnap] = await Promise.all([
                    getDocs(collection(db, 'users')),
                    getDocs(collection(db, 'admins')),
                    getDocs(collection(db, 'boutiques'))
                ]);
                setTotalUsers(usersSnap.size + adminsSnap.size + shopsSnap.size);
            } catch (error) {
                console.error('Impossible de charger le nombre total d’utilisateurs:', error);
                setTotalUsers(0);
            }
        };
        loadUserStats();
    }, []);

    useEffect(() => {
        let isLocalInitialLoad = true;
        const unsubscribe = onSnapshot(collection(db, "boutiques"), (snapshot) => {
            const shops = snapshot.docs.map(d => {
                const data = d.data();
                // Calcul de l'expiration et de la progression de l'abonnement
                let expiration;
                let subscriptionStart;
                const now = new Date();

                if (data.validUntil) {
                    expiration = data.validUntil.toDate();
                    // On assume qu'une période d'abonnement dure 30 jours
                    subscriptionStart = new Date(expiration);
                    subscriptionStart.setDate(subscriptionStart.getDate() - 30);
                } else {
                    const dateCreation = data.createdAt?.toDate() || new Date();
                    subscriptionStart = dateCreation;
                    expiration = new Date(dateCreation);
                    expiration.setDate(expiration.getDate() + 30); // 30 jours gratuits
                }
                
                const totalDuration = expiration - subscriptionStart;
                const remainingDuration = Math.max(0, expiration - now);
                const daysLeft = Math.ceil(remainingDuration / (1000 * 60 * 60 * 24));
                const progress = totalDuration > 0 ? (remainingDuration / totalDuration) * 100 : 0;
                
                // Désactivation automatique si expiré
                if (daysLeft === 0 && data.active) {
                    updateDoc(doc(db, "boutiques", d.id), { active: false });
                }

                return { id: d.id, ...data, daysLeft, expirationDate: expiration, progress: Math.max(0, Math.min(100, progress)) };
            });
            setBoutiques(shops);

            if (isInitialLoad.current.boutiques) {
                isInitialLoad.current.boutiques = false;
            } else if (activeTab !== 'shop-list') {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === "added") {
                        setNewShopCount(prev => prev + 1);
                    }
                });
            }
        });
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        const unsubscribeOrders = onSnapshot(collection(db, "orders"), (snapshot) => {
            setOrders(snapshot.docs.map(orderDoc => ({ id: orderDoc.id, ...orderDoc.data() })));
            if (ordersInitialLoad.current) {
                ordersInitialLoad.current = false;
            } else if (snapshot.docChanges().some(change => change.type === 'added') && !snapshot.metadata.fromCache && document.visibilityState === 'visible') {
                if (window.Notification?.permission === 'granted') new Notification('Pleiade • Nouvelle commande', { body: 'Une nouvelle commande vient d’être enregistrée.' });
            }
        });
        return () => unsubscribeOrders();
    }, []);

    const enableNotifications = async () => {
        if (!window.Notification) return;
        const permission = await window.Notification.requestPermission();
        setNotificationPermission(permission);
    };

    // --- NOUVEAU: Charger les témoignages ---
    useEffect(() => {
        const q = query(collection(db, "testimonials"), orderBy("createdAt", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const newTestimonialsData = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            
            if (isInitialLoad.current.testimonials) {
                isInitialLoad.current.testimonials = false;
            } else if (activeTab !== 'testimonials') {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === "added") {
                        setNewTestimonialCount(prev => prev + 1);
                    }
                });
            }
            setTestimonials(newTestimonialsData);
        });
        return () => unsubscribe();
    }, []);

    // --- NOUVEAU: Charger l'équipe depuis Firestore ---
    useEffect(() => {
        const unsubscribeAdmins = onSnapshot(collection(db, "admins"), (snapshot) => {
            const recruitedAdmins = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

            // Combine static and dynamic lists, avoiding duplicates by name
            const combinedTeam = [...SUPER_ADMINS];
            const superAdminNames = new Set(SUPER_ADMINS.map(a => a.name));

            recruitedAdmins.forEach(recruited => {
                if (!superAdminNames.has(recruited.name)) {
                    combinedTeam.push(recruited);
                }
            });
            setEquipe(combinedTeam);
        });
        return () => unsubscribeAdmins();
    }, []);

    const toggleStatus = async (id, currentStatus) => {
        await updateDoc(doc(db, "boutiques", id), { active: !currentStatus });
    };

    const renewSubscription = async (id, currentExpiration) => {
        const newExpiration = new Date(currentExpiration || new Date());
        if (newExpiration < new Date()) newExpiration.setTime(Date.now()); // Si déjà expiré, on repart de maintenant
        newExpiration.setDate(newExpiration.getDate() + 30); // Ajout de 30 jours
        
        await updateDoc(doc(db, "boutiques", id), { active: true, validUntil: Timestamp.fromDate(newExpiration) });
    };

    const addSubscriptionDays = async (e) => {
        e.preventDefault();
        const days = Number(subscriptionDays);
        if (!subscriptionShop || !Number.isInteger(days) || days < 1) return;
        const expiration = new Date(subscriptionShop.expirationDate || new Date());
        if (expiration < new Date()) expiration.setTime(Date.now());
        expiration.setDate(expiration.getDate() + days);
        await updateDoc(doc(db, "boutiques", subscriptionShop.id), { active: true, validUntil: Timestamp.fromDate(expiration) });
        setSubscriptionShop(null);
        setSubscriptionDays(1);
    };

    const updateShopDetails = async (e) => {
        e.preventDefault();
        if (!editingShop) return;
        const { id, ...changes } = editingShop;
        await updateDoc(doc(db, "boutiques", id), { name: changes.name, email: changes.email, phone: changes.phone, address: changes.address });
        setEditingShop(null);
    };

    const convertToBase64 = (file) => {
        return compressImage(file, 1280, 0.72);
    };

    const handleCreateShop = async (e) => {
        e.preventDefault();
        if (!newShop.name || !newShop.email || !newShop.password) {
            alert("Veuillez remplir tous les champs obligatoires.");
            return;
        }
        const normalizedEmail = newShop.email.trim().toLowerCase();
        const normalizedName = newShop.name.trim();

        const [existingAccount, existingBoutiqueByEmail, existingBoutiqueByName] = await Promise.all([
            getDocs(query(collection(db, 'accounts'), where('email', '==', normalizedEmail))),
            getDocs(query(collection(db, 'boutiques'), where('email', '==', normalizedEmail))),
            getDocs(query(collection(db, 'boutiques'), where('name', '==', normalizedName)))
        ]);

        if (!existingAccount.empty || !existingBoutiqueByEmail.empty) {
            alert('Un compte ou une boutique avec ce mail existe déjà. Impossible d’enregistrer le même email deux fois.');
            return;
        }

        if (!existingBoutiqueByName.empty) {
            alert('Une boutique avec ce nom existe déjà. Vous ne pouvez pas enregistrer deux fois la même boutique.');
            return;
        }

        if (!isValidName(newShop.name) || !isValidEmail(newShop.email)) {
            alert('Veuillez vérifier le nom et l’adresse e-mail de la boutique.');
            return;
        }
        if (!isStrongPassword(newShop.password)) {
            alert(passwordError);
            return;
        }
        setIsSubmitting(true);

        let imageUrl = "";
        if (newShop.img) {
            try {
                imageUrl = await convertToBase64(newShop.img);
            } catch (error) {
                console.error("Erreur lors du téléchargement de l'image de la boutique: ", error);
                alert("Une erreur est survenue lors du téléchargement de l'image.");
                setIsSubmitting(false);
                return;
            }
        }

        const initialExpiration = new Date();
        initialExpiration.setDate(initialExpiration.getDate() + 30);

        try {
            const { password, ...shopData } = newShop;
            const shopRef = await addDoc(collection(db, "boutiques"), {
                ...shopData,
                img: imageUrl || "",
                role: 'boutique',
                email: normalizedEmail,
                name: newShop.name.trim(),
                active: true,
                createdAt: serverTimestamp(),
                validUntil: Timestamp.fromDate(initialExpiration),
                cloudAccountCreated: false,
                accountType: 'boutique'
            });

            await setDoc(doc(db, 'accounts', shopRef.id), {
                uid: shopRef.id,
                shopId: shopRef.id,
                email: normalizedEmail,
                name: newShop.name.trim(),
                role: 'boutique',
                accountType: 'boutique',
                createdAt: serverTimestamp(),
                source: 'admin-panel'
            }, { merge: true });

            try {
                const token = auth.currentUser ? await auth.currentUser.getIdTokenResult() : null;
                if (token?.claims?.role === 'admin') {
                    try {
                        const createAccount = httpsCallable(getFunctions(), 'createManagedAccount');
                        const account = await createAccount({ email: newShop.email, password, name: newShop.name, role: 'boutique', shopId: shopRef.id });
                        await updateDoc(shopRef, { authUid: account.data.uid, cloudAccountCreated: true });
                        await updateDoc(doc(db, 'accounts', shopRef.id), { authUid: account.data.uid, cloudAccountCreated: true });
                    } catch (accountError) {
                        console.warn('La création du compte Firebase de la boutique est indisponible pour le moment. La boutique est sauvegardée localement.', accountError);
                        await updateDoc(shopRef, { cloudAccountCreated: false, note: 'La création automatique du compte boutique est désactivée tant que les fonctions Cloud Firebase ne sont pas déployées.' });
                        await updateDoc(doc(db, 'accounts', shopRef.id), { cloudAccountCreated: false, note: 'La création automatique du compte boutique est désactivée tant que les fonctions Cloud Firebase ne sont pas déployées.' });
                        alert('La boutique a bien été créée dans la base, mais la création du compte Firebase est actuellement indisponible. Activez les fonctions Cloud sur Firebase pour l’authentification automatique.');
                    }
                } else {
                    await updateDoc(shopRef, { cloudAccountCreated: false, note: 'Compte Firebase non créé : droits admin manquants.' });
                    await updateDoc(doc(db, 'accounts', shopRef.id), { cloudAccountCreated: false, note: 'Compte Firebase non créé : droits admin manquants.' });
                    throw new Error('Compte boutique : authentification administrateur Firebase requise.');
                }
            } catch (accountError) {
                console.warn('Erreur lors de la création du compte boutique côté Cloud:', accountError);
            }

            setNewShop({ name: "", email: "", password: "", phone: "", address: "", img: null });
            setShopImagePreview(null);
            setShowForm(false);
            alert("Boutique enregistrée avec succès.");
        } catch (error) {
            console.error("Erreur lors de la création de la boutique :", error);
            alert(`Erreur lors de la création de la boutique: ${error.message}`);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setNewAdmin({...newAdmin, image: file});
            setImagePreview(URL.createObjectURL(file));
        }
    };

    const handleProfileImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setProfileData({...profileData, image: file});
            setProfileImagePreview(URL.createObjectURL(file));
        }
    };

    const handleShopImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setNewShop({...newShop, img: file});
            setShopImagePreview(URL.createObjectURL(file)); // Ensure preview updates
        }
    };

    const handleRecruitAdmin = async (e) => {
        e.preventDefault();
        if (!newAdmin.name || !newAdmin.code) {
            alert("Le nom et le code sont obligatoires.");
            return;
        }
        const normalizedEmail = newAdmin.email.trim().toLowerCase();
        const existingAdmin = await getDocs(query(collection(db, 'accounts'), where('email', '==', normalizedEmail)));
        if (!editingAgent && !normalizedEmail) {
            alert('L’e-mail est obligatoire pour créer le compte Firebase de l’agent.');
            return;
        }
        if (!editingAgent && !existingAdmin.empty) {
            alert('Une personne avec ce mail existe déjà. Utilisez un autre e-mail ou connectez-vous à ce compte.');
            return;
        }
        if (!editingAgent && !newAdmin.email) {
            alert("L’e-mail est obligatoire pour créer le compte Firebase de l’agent.");
            return;
        }
        if (!isValidName(newAdmin.name) || !isValidEmail(newAdmin.email)) {
            alert('Veuillez vérifier le nom et l’adresse e-mail de l’agent.');
            return;
        }
        if (!isStrongPassword(newAdmin.code)) {
            alert(passwordError);
            return;
        }
        setIsSubmitting(true);

        let imageUrl = editingAgent?.img || `https://i.pravatar.cc/150?u=${newAdmin.name}`;
        if (newAdmin.image) {
            try {
                imageUrl = await convertToBase64(newAdmin.image);
            } catch (error) {
                console.error("Erreur lors du recrutement de l'admin: ", error);
                alert("Une erreur est survenue lors du téléchargement de l'image.");
                setIsSubmitting(false);
                return;
            }
        }

        const newAdminData = {
            name: newAdmin.name.toLowerCase(),
            email: normalizedEmail,
            role: newAdmin.role,
            img: imageUrl
        };
        const firebaseRole = ({
            'Admin': 'admin',
            'Caissier': 'caissier',
            'Manager': 'manager',
            'Chargé de demandes de partenariat': 'partenariat',
            'Développeur': 'developpeur',
            'Designer': 'designer'
        })[newAdmin.role] || 'admin';

        try {
            if (editingAgent) {
                await updateDoc(doc(db, "admins", editingAgent.id), newAdminData);
                if (editingAgent.authUid) {
                    const assignRole = httpsCallable(getFunctions(), 'assignUserRole');
                    await assignRole({ uid: editingAgent.authUid, role: firebaseRole });
                }
                alert(`${newAdmin.name} a été modifié avec succès !`);
            } else {
                const token = auth.currentUser ? await auth.currentUser.getIdTokenResult() : null;
                if (token?.claims?.role === 'admin') {
                    const createAccount = httpsCallable(getFunctions(), 'createManagedAccount');
                    const result = await createAccount({ email: newAdmin.email, password: newAdmin.code, name: newAdmin.name, role: firebaseRole });
                    await addDoc(collection(db, "admins"), { ...newAdminData, authUid: result.data.uid });
                } else {
                    throw new Error('Compte admin : authentification administrateur Firebase requise.');
                }
                alert(`${newAdmin.name} a été recruté avec succès !`);
            }
            setShowRecruitModal(false);
            setEditingAgent(null);
            setNewAdmin({ name: "", email: "", code: "", role: "Admin", image: null });
            setImagePreview(null);
        } catch (error) {
            console.error("Erreur lors du recrutement de l'admin: ", error);
            alert("Une erreur est survenue lors du recrutement. Veuillez réessayer.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEditAgent = (agent) => {
        setEditingAgent(agent);
        setNewAdmin({ name: agent.name || "", email: agent.email || "", code: agent.code || "", role: agent.role || "Admin", image: null });
        setImagePreview(agent.img || null);
        setShowRecruitModal(true);
    };

    const handleDeleteAgent = async (agent) => {
        if (!agent.id || !window.confirm(`Supprimer le compte de ${agent.name} ?`)) return;
        await deleteDoc(doc(db, "admins", agent.id));
    };

    const handleDownloadMemberCard = async (member) => {
        const card = document.createElement('div');
        card.className = 'member-card-export';
        card.innerHTML = `
            <div class="member-card-topline"><div class="member-card-brand">PLEIADE<span>TECH</span></div><div class="member-card-chip">MEMBRE OFFICIEL</div></div>
            <div class="member-card-body"><div class="member-card-avatar"><img class="member-card-photo" alt="" /><span class="member-card-avatar-fallback">P</span></div><div class="member-card-identity"><div class="member-card-label">CARTE DE MEMBRE</div><div class="member-card-name"></div><div class="member-card-role"></div><div class="member-card-meta"><span class="member-card-id"></span><span class="member-card-date"></span></div><div class="member-card-contact"><span class="member-card-email"></span><span>Connexion sécurisée par Firebase</span></div></div></div>
            <div class="member-card-footer"><span>PLEIADE ACADEMY</span><span>pleiadetech@gmail.com</span><span>AUTHENTICITÉ &amp; EXCELLENCE</span></div>`;
        const name = member.name || 'Membre Pleiade';
        card.querySelector('.member-card-name').textContent = name;
        card.querySelector('.member-card-role').textContent = member.role || 'Agent Pleiade';
        card.querySelector('.member-card-id').textContent = `ID ${member.authUid || member.id || 'PLEIADE'}`;
        card.querySelector('.member-card-date').textContent = `Émis le ${new Date().toLocaleDateString('fr-FR')}`;
        card.querySelector('.member-card-email').textContent = member.email || 'Compte membre enregistré';
        card.querySelector('.member-card-avatar-fallback').textContent = name.charAt(0).toUpperCase();
        let photoReady = Promise.resolve();
        if (member.img) {
            const photo = card.querySelector('.member-card-photo');
            photo.src = member.img;
            photoReady = new Promise(resolve => {
                photo.onload = () => {
                    card.querySelector('.member-card-avatar-fallback').style.display = 'none';
                    resolve();
                };
                photo.onerror = resolve;
            });
        }
        document.body.appendChild(card);
        try {
            await photoReady;
            const canvas = await html2canvas(card, { scale: 3, useCORS: true, backgroundColor: '#101827' });
            const link = document.createElement('a');
            link.download = `carte-pleiade-${name.replace(/\s+/g, '-').toLowerCase()}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } finally {
            card.remove();
        }
    };

    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const adminsRef = collection(db, "admins");
            // Chercher l'admin par son nom actuel (minuscules pour la recherche)
            const q = query(adminsRef, where("name", "==", currentAdmin.toLowerCase()));
            const querySnapshot = await getDocs(q);

            let imageUrl = null;
            if (profileData.image) {
                imageUrl = await convertToBase64(profileData.image);
            }

            const updateData = {
                name: profileData.newName.toLowerCase(), // Normaliser le nom
                ...(profileData.code && { code: profileData.code }),
                ...(imageUrl && { img: imageUrl })
            };

            if (!querySnapshot.empty) {
                // Mise à jour d'un admin existant
                const docRef = querySnapshot.docs[0].ref;
                await updateDoc(docRef, updateData);
            } else {
                // Création d'un profil pour un admin "par défaut" qui veut personnaliser son compte
                await addDoc(adminsRef, {
                    ...updateData,
                    role: "Admin",
                    code: profileData.code || "0000" // Code par défaut si non fourni
                });
            }

            // Mettre à jour le localStorage pour que l'interface reflète le changement immédiatement
            const user = JSON.parse(localStorage.getItem("user"));
            user.name = profileData.newName;
            localStorage.setItem("user", JSON.stringify(user));
            
            alert("Profil mis à jour ! Veuillez vous reconnecter si vous avez changé votre nom.");
            setShowProfileModal(false);
            window.location.reload(); // Rafraîchir pour prendre en compte le nouveau nom partout
        } catch (error) {
            console.error("Erreur mise à jour profil:", error);
            alert("Erreur lors de la mise à jour.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const nextMember = () => setCurrentTeamIndex((prev) => equipe.length ? (prev + 1) % equipe.length : 0);
    const prevMember = () => setCurrentTeamIndex((prev) => equipe.length ? (prev - 1 + equipe.length) % equipe.length : 0);

    const totalBoutiques = boutiques.length;
    const boutiquesActives = boutiques.filter(b => b.active).length;
    const santeReseau = totalBoutiques > 0 ? ((boutiquesActives / totalBoutiques) * 100).toFixed(0) : 0;
    const getOrderDate = (order) => order.createdAt?.toDate?.() || null;
    const formatAmount = (amount, currency = 'USD') => `${Number(amount || 0).toLocaleString('fr-FR')} ${currency}`;
    const formatOrderTotal = (order) => formatAmount(order.total, order.currency || order.products?.[0]?.currency || 'USD');
    const getStatusLabel = (status) => ({ pending: 'En attente', confirmed: 'Confirmée', prepared: 'Préparée', delivered: 'Livrée', cancelled: 'Annulée' })[status] || 'En attente';
    const formatOrdersTotal = (ordersToFormat) => Object.entries(ordersToFormat.reduce((totals, order) => {
        const currency = order.currency || order.products?.[0]?.currency || 'USD';
        totals[currency] = (totals[currency] || 0) + Number(order.total || 0);
        return totals;
    }, {})).map(([currency, amount]) => formatAmount(amount, currency)).join(' • ') || '0 USD';
    const updateOrderStatus = async (orderId, status) => {
        await updateDoc(doc(db, 'orders', orderId), { status });
        setOrders(current => current.map(order => order.id === orderId ? { ...order, status } : order));
    };
    const periodStart = new Date();
    if (orderPeriod === 'day') periodStart.setHours(0, 0, 0, 0);
    if (orderPeriod === 'week') periodStart.setDate(periodStart.getDate() - 7);
    if (orderPeriod === 'month') periodStart.setMonth(periodStart.getMonth() - 1);
    if (orderPeriod === 'year') periodStart.setFullYear(periodStart.getFullYear() - 1);
    const visibleOrders = orders.filter(order => {
        const date = getOrderDate(order);
        const matchesPeriod = orderPeriod === 'all' || (date && date >= periodStart);
        const needle = orderSearch.toLowerCase();
        const matchesSearch = !needle || [order.clientName, order.shopName, order.clientPhone].some(value => value?.toLowerCase().includes(needle));
        return matchesPeriod && matchesSearch;
    }).sort((a, b) => (getOrderDate(b)?.getTime() || 0) - (getOrderDate(a)?.getTime() || 0));
    const growthData = Array.from({ length: 7 }, (_, index) => {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() - (6 - index));
        const nextDate = new Date(date);
        nextDate.setDate(nextDate.getDate() + 1);
        const dayOrders = orders.filter(order => {
            const orderDate = getOrderDate(order);
            return orderDate && orderDate >= date && orderDate < nextDate;
        });
        return {
            label: date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
            count: dayOrders.length,
            revenue: dayOrders.reduce((sum, order) => sum + Number(order.total || 0), 0)
        };
    });
    const growthRevenueByCurrency = orders.filter(order => {
        const date = getOrderDate(order);
        return date && date >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    }).reduce((totals, order) => {
        const currency = order.currency || order.products?.[0]?.currency || 'USD';
        totals[currency] = (totals[currency] || 0) + Number(order.total || 0);
        return totals;
    }, {});
    const growthRevenueLabel = Object.entries(growthRevenueByCurrency).map(([currency, amount]) => formatAmount(amount, currency)).join(' • ') || '0 USD';
    const maxGrowthRevenue = Math.max(...growthData.map(day => day.revenue), 1);
    const growthOrders = growthData.reduce((sum, day) => sum + day.count, 0);
    const shopStats = boutiques.map(shop => {
        const shopOrders = orders.filter(order => order.shopId === shop.id);
        const customers = new Set(shopOrders.map(order => order.clientPhone || order.clientName).filter(Boolean));
        const productsSold = shopOrders.reduce((sum, order) => sum + (order.products?.reduce((productSum, product) => productSum + (Number(product.qty) || 0), 0) || 0), 0);
        return {
            id: shop.id,
            name: shop.name,
            orders: shopOrders.length,
            customers: customers.size,
            products: productsSold,
            revenue: shopOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
            revenueLabel: formatOrdersTotal(shopOrders)
        };
    }).sort((a, b) => b.revenue - a.revenue);
    const activities = [
        ...orders.map(order => ({ id: `order-${order.id}`, type: 'Commande', title: `Commande de ${order.clientName || 'Client'}`, detail: `${order.shopName || 'Boutique'} • ${formatOrderTotal(order)}`, date: getOrderDate(order) })),
        ...boutiques.map(shop => ({ id: `shop-${shop.id}`, type: 'Boutique', title: `Boutique ${shop.name}`, detail: 'Compte boutique enregistré', date: shop.createdAt?.toDate?.() || null })),
        ...equipe.filter(member => member.id && !member.id.startsWith('super_')).map(member => ({ id: `agent-${member.id}`, type: 'Agent', title: `${member.name} a rejoint Pleiade`, detail: member.role || 'Agent', date: member.createdAt?.toDate?.() || null })),
        ...testimonials.map(testimonial => ({ id: `testimonial-${testimonial.id}`, type: 'Témoignage', title: `Témoignage de ${testimonial.shopName || 'Boutique'}`, detail: testimonial.comment || '', date: testimonial.createdAt?.toDate?.() || null }))
    ];
    const visibleActivities = activities.filter(activity => {
        const needle = activitySearch.toLowerCase();
        const matchesSearch = !needle || `${activity.title} ${activity.detail} ${activity.type}`.toLowerCase().includes(needle);
        const matchesPeriod = activityPeriod === 'all' || (activity.date && activity.date >= (() => { const start = new Date(); if (activityPeriod === 'day') start.setHours(0, 0, 0, 0); if (activityPeriod === 'week') start.setDate(start.getDate() - 7); if (activityPeriod === 'month') start.setMonth(start.getMonth() - 1); if (activityPeriod === 'year') start.setFullYear(start.getFullYear() - 1); return start; })());
        return matchesSearch && matchesPeriod;
    }).sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));

    const handleDownloadWeeklyReport = () => {
        const report = new jsPDF();
        report.setFillColor(15, 23, 42);
        report.rect(0, 0, 210, 42, 'F');
        report.setTextColor(255, 255, 255);
        report.setFontSize(21);
        report.text('PLEIADE TECH', 14, 17);
        report.setFontSize(11);
        report.setTextColor(212, 175, 55);
        report.text('RAPPORT DE PERFORMANCE COMMERCIALE', 14, 26);
        report.setTextColor(220, 226, 235);
        report.setFontSize(9);
        report.text(`Période : ${new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toLocaleDateString('fr-FR')} - ${new Date().toLocaleDateString('fr-FR')}`, 14, 35);
        report.text(`Généré le ${new Date().toLocaleString('fr-FR')}`, 138, 35);
        report.setTextColor(25, 35, 52);
        report.setFontSize(12);
        report.text('Synthèse générale', 14, 56);
        report.setFillColor(240, 244, 248);
        report.roundedRect(14, 62, 56, 24, 3, 3, 'F');
        report.roundedRect(77, 62, 56, 24, 3, 3, 'F');
        report.roundedRect(140, 62, 56, 24, 3, 3, 'F');
        report.setFontSize(8);
        report.setTextColor(100, 110, 125);
        report.text('COMMANDES', 18, 70); report.text('CHIFFRE D’AFFAIRES', 81, 70); report.text('BOUTIQUES', 144, 70);
        report.setFontSize(13); report.setTextColor(25, 35, 52);
        report.text(String(growthOrders), 18, 80); report.text(growthRevenueLabel, 81, 80); report.text(String(totalBoutiques), 144, 80);
        autoTable(report, {
            startY: 98,
            head: [['Boutique', 'Commandes', 'Clients', 'Articles', 'Chiffre d’affaires']],
            body: shopStats.map(shop => [shop.name, shop.orders, shop.customers, shop.products, shop.revenueLabel]),
            headStyles: { fillColor: [212, 175, 55], textColor: [15, 23, 42], fontStyle: 'bold' },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            styles: { fontSize: 9, cellPadding: 4, textColor: [45, 55, 72] },
            columnStyles: { 0: { cellWidth: 48 }, 4: { cellWidth: 40 } }
        });
        const finalY = report.lastAutoTable.finalY + 14;
        report.setFontSize(10); report.setTextColor(100, 110, 125);
        report.text('Statuts des commandes', 14, finalY);
        const statusCounts = ['pending', 'confirmed', 'prepared', 'delivered', 'cancelled'].map(status => `${getStatusLabel(status)} : ${orders.filter(order => order.status === status).length}`);
        report.setTextColor(45, 55, 72);
        report.text(statusCounts.join('   •   '), 14, finalY + 8);
        report.save(`rapport-pleiade-${new Date().toISOString().slice(0, 10)}.pdf`);
    };

    const deleteOrder = async (order) => {
        if (window.confirm(`Supprimer la commande de ${order.clientName || 'ce client'} ?`)) {
            await deleteDoc(doc(db, 'orders', order.id));
        }
    };

    const sendOrderToWhatsApp = (order) => {
        const shop = boutiques.find(item => item.id === order.shopId);
        const phone = (shop?.phone || '').replace(/\D/g, '');
        if (!phone) {
            window.alert('Aucun numéro WhatsApp n’est enregistré pour cette boutique.');
            return;
        }
        const items = order.products?.map(product => `${product.name} x${product.qty}`).join(', ') || 'Articles non détaillés';
        const message = `Bonjour ${shop.name}, nouvelle commande de ${order.clientName || 'un client'} : ${items}. Total : ${formatOrderTotal(order)}. Téléphone client : ${order.clientPhone || 'non renseigné'}. Adresse : ${order.address || order.quartier || 'retrait en boutique'}.`;
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    };

    const renderNavLinks = (isMobile = false) => {
        const links = [
            { id: 'dashboard', label: "Tableau de bord", icon: <LayoutDashboard size={18} /> },
            { id: 'shops', label: "Boutiques", icon: <Store size={18} />, count: newShopCount },
            { id: 'orders', label: "Commandes", icon: <ShoppingBag size={18} />, count: orders.filter(order => !order.read).length },
            { id: 'history', label: "Historique", icon: <History size={18} /> },
            { id: 'analytics', label: "Analyses", icon: <BarChart3 size={18} /> },
            { id: 'certificats', label: "Certificats", icon: <Award size={18} /> },
            { id: 'team', label: "Équipe", icon: <Users size={18} /> },
            { id: 'testimonials', label: "Témoignages", icon: <MessageSquare size={18} />, count: newTestimonialCount },
        ];

        return links.map(link => (
            <li key={link.id} className={activeTab === link.id ? 'active' : ''}>
                <button onClick={() => {
                    setActiveTab(link.id);
                    setIsSidebarOpen(false);
                    if (link.id === 'testimonials') setNewTestimonialCount(0);
                    if (link.id === 'shops') setNewShopCount(0);
                }}>
                    {link.icon} <span>{link.label}</span>
                    {link.count > 0 && <span className="notification-badge-admin">{link.count}</span>}
                </button>
            </li>
        ));
    };

    return (
        <div className={`admin-container ${isSidebarOpen ? 'sidebar-open' : ''}`}>
            {/* MENU PLEIN ÉCRAN (Nouvelle Méthode) */}
            <aside className={`admin-sidebar ${isSidebarOpen ? 'open' : ''}`}>
                <div className="sidebar-header">
                    <h3 className="menu-title-premium">MENU PLEIADE</h3>
                    <button className="close-sidebar-btn" onClick={() => setIsSidebarOpen(false)}><X/></button>
                </div>
                <nav className="sidebar-nav-container">
                    <ul className="menu-list-mobile">
                        {renderNavLinks(true)}
                    </ul>
                    <button className="logout-btn-sidebar" onClick={onLogout}>
                        <LogOut size={18}/> Se déconnecter
                    </button>
                </nav>
            </aside>

            {/* NAVBAR PROFESSIONNELLE */}
            <header className="admin-navbar">
                <div className="navbar-left"> 
                    <button className="hamburger-btn" onClick={() => setIsSidebarOpen(true)}><Menu size={24}/></button>
                    <div className="logo-text-admin" >PLEIADE<span style={{color:"yellow"}}>TECH</span></div>
                    <nav className="navbar-desktop">
                        <ul className="menu-list-desktop"> {/* Enveloppe les liens dans une liste */}
                            {renderNavLinks(false)}
                        </ul>
                    </nav>
                </div>
                <div className="navbar-right">
                    <div className="user-info">
                        <button className="avatar-mini avatar-button" onClick={() => currentMember && setZoomedMember(currentMember)} title="Agrandir la photo de profil" disabled={!currentMember}>
                            {currentMember?.img ? <img src={currentMember.img} alt={currentAdmin} /> : currentAdmin[0]}
                        </button>
                        <span className="user-name-desktop">{currentAdmin}</span>
                        {/* <button className="icon-btn" onClick={() => setShowProfileModal(true)} title="Mon Profil">
                            <Settings size={16} />
                        </button> */}
                    </div>
                </div>
            </header>

            {/* CONTENU PRINCIPAL */}
            <main className="admin-content">
                {/* VUE DASHBOARD */}
                {activeTab === 'dashboard' && (
                    <div className="tab-content">
                        <header className="content-header">
                            <h1>Vue d'ensemble</h1>
                            <p>Bienvenue dans votre centre de contrôle.</p>
                        </header>
                        <div className="stats-grid">
                            <div className="glass-card stat">
                                <Users className="icon gold" />
                                <div>
                                    <h3>{totalUsers ?? '—'}</h3>
                                    <p>Utilisateurs</p>
                                </div>
                            </div>
                            <div className="glass-card stat">
                                <TrendingUp className="icon gold" />
                                <div>
                                    <h3>{totalBoutiques}</h3>
                                    <p>Total Franchises</p>
                                </div>
                            </div>
                            <div className="glass-card stat">
                                <Activity className="icon green" />
                                <div>
                                    <h3>{boutiquesActives}</h3>
                                    <p>Boutiques Actives</p>
                                </div>
                            </div>
                            <div className="glass-card stat">
                                <Shield className="icon blue" />
                                <div>
                                    <h3>{santeReseau}%</h3>
                                    <p>Santé Réseau</p>
                                </div>
                            </div>
                        </div>
                        <div className="dashboard-overview-grid">
                            <section className="glass-card dashboard-panel">
                                <div className="panel-heading"><div><span className="eyebrow">Pilotage</span><h2>Actions rapides</h2></div></div>
                                <div className="quick-actions">
                                    <button className="primary-btn" onClick={() => setShowForm(true)}><Plus size={17}/> Nouvelle boutique</button>
                                    <button className="secondary-btn" onClick={() => { setActiveTab('team'); setShowRecruitModal(true); }}><UserPlus size={17}/> Recruter un agent</button>
                                </div>
                            </section>
                            <section className="glass-card dashboard-panel network-summary">
                                <div className="panel-heading"><div><span className="eyebrow">Réseau Pleiade</span><h2>État opérationnel</h2></div><Activity className="gold" size={20}/></div>
                                <div className="summary-line"><span>Agents enregistrés</span><strong>{equipe.length}</strong></div>
                                <div className="summary-line"><span>Boutiques actives</span><strong>{boutiquesActives}/{totalBoutiques}</strong></div>
                            </section>
                            <section className="glass-card dashboard-panel notification-panel">
                                <div className="panel-heading"><div><span className="eyebrow">Centre d’alertes</span><h2>Notifications système</h2></div><Bell className="gold" size={20}/></div>
                                <p>{notificationPermission === 'granted' ? 'Les nouvelles commandes peuvent vous alerter.' : notificationPermission === 'denied' ? 'Les notifications sont bloquées par le navigateur.' : 'Activez les alertes pour suivre les nouveaux mouvements.'}</p>
                                {notificationPermission !== 'granted' && notificationPermission !== 'denied' && <button className="secondary-btn" onClick={enableNotifications}><Bell size={16}/> Activer les notifications</button>}
                            </section>
                        </div>
                    </div>
                )}

                {/* VUE BOUTIQUES */}
                {activeTab === 'shops' && (
                    <div className="tab-content">
                        <header className="content-header">
                            <h1>Gestion des Boutiques</h1>
                            <button className="primary-btn" onClick={() => setShowForm(true)}>
                                <Plus size={18}/> Créer une Boutique
                            </button>
                        </header>
                        <div className="shop-grid">
                            {boutiques.map(shop => (
                                <div className="shop-card glass-card" key={shop.id}>
                                    <div className="shop-card-header">
                                        <span className={`status-dot ${shop.active ? 'active' : 'inactive'}`}>
                                            {shop.active ? 'Actif' : 'Suspendu'}
                                        </span>
                                        <div className={`status-pill ${shop.daysLeft < 7 ? 'critical' : 'normal'}`}>
                                            <Clock size={14}/> {shop.daysLeft} jours restants
                                        </div>
                                    </div>
                                    <div className="shop-card-body">
                                        <div className="shop-avatar">{shop.name[0]}</div>
                                        <h3 className="shop-name">{shop.name}</h3>
                                        <p className="shop-mail">{shop.email}</p>
                                        <div className="subscription-progress-container" title={`${shop.progress.toFixed(0)}% restant`}>
                                            <div className="progress-bar" style={{ width: `${shop.progress}%` }}></div>
                                        </div>
                                    </div>
                                    <div className="shop-card-footer">
                                        <button onClick={() => toggleStatus(shop.id, shop.active)} className="icon-btn" title={shop.active ? 'Suspendre' : 'Activer'}>
                                            <Power size={16}/>
                                        </button>
                                        <button onClick={() => { setSubscriptionShop(shop); setSubscriptionDays(1); }} className="icon-btn" title="Ajouter des jours d’abonnement">
                                            <Plus size={16}/>
                                        </button>
                                        <button onClick={() => renewSubscription(shop.id, shop.expirationDate)} className="icon-btn" title="Renouveler Abonnement (+30 jours)">
                                            <RefreshCw size={16}/>
                                        </button>
                                        <button onClick={() => setEditingShop({ id: shop.id, name: shop.name || '', email: shop.email || '', phone: shop.phone || '', address: shop.address || '' })} className="icon-btn" title="Modifier la boutique">
                                            <Pencil size={16}/>
                                        </button>
                                        <button onClick={() => deleteDoc(doc(db, "boutiques", shop.id))} className="icon-btn delete" title="Supprimer">
                                            <Trash2 size={16}/>
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'orders' && (
                    <div className="tab-content orders-view">
                        <header className="content-header">
                            <div><h1>Suivi des commandes</h1><p>Activité commerciale de toutes les boutiques.</p></div>
                            <div className="orders-total"><strong>{visibleOrders.length}</strong><span>résultat(s)</span></div>
                        </header>
                        <div className="orders-toolbar glass-card">
                            <label className="order-search"><Search size={17}/><input value={orderSearch} onChange={e => setOrderSearch(e.target.value)} placeholder="Rechercher client, boutique ou téléphone" /></label>
                            <div className="period-filters">
                                {['all', 'day', 'week', 'month', 'year'].map(period => <button key={period} className={orderPeriod === period ? 'active' : ''} onClick={() => setOrderPeriod(period)}><CalendarDays size={15}/>{({ all: 'Tout', day: 'Jour', week: 'Semaine', month: 'Mois', year: 'Année' })[period]}</button>)}
                            </div>
                        </div>
                        <div className="orders-table glass-card">
                            <div className="orders-table-head"><span>Client</span><span>Boutique</span><span>Articles</span><span>Total</span><span>Date</span><span>Statut</span><span>Actions</span></div>
                            {visibleOrders.length === 0 ? <p className="empty-state">Aucune commande pour cette période.</p> : visibleOrders.map(order => {
                                const date = getOrderDate(order);
                                return <div className="orders-table-row" key={order.id}>
                                    <div><strong>{order.clientName || 'Client'}</strong><small>{order.clientPhone || 'Téléphone absent'}</small></div>
                                    <strong>{order.shopName || 'Boutique'}</strong>
                                    <div className="order-products">{order.products?.map(product => <span key={product.id || product.name}>{product.name} × {product.qty}</span>)}</div>
                                    <strong className="order-price">{formatOrderTotal(order)}</strong>
                                    <span>{date ? date.toLocaleDateString('fr-FR') : 'En attente'}</span>
                                    <select className={`order-status ${order.status || 'pending'}`} value={order.status || 'pending'} onChange={e => updateOrderStatus(order.id, e.target.value)} aria-label={`Statut commande ${order.clientName || ''}`}>
                                        <option value="pending">En attente</option><option value="confirmed">Confirmée</option><option value="prepared">Préparée</option><option value="delivered">Livrée</option><option value="cancelled">Annulée</option>
                                    </select>
                                    <div className="order-actions">{(order.status || 'pending') === 'pending' && <button className="icon-btn whatsapp-btn" onClick={() => sendOrderToWhatsApp(order)} title="Envoyer au WhatsApp de la boutique"><Send size={16}/></button>}<button className="icon-btn delete" onClick={() => deleteOrder(order)} title="Supprimer la commande"><Trash2 size={16}/></button></div>
                                </div>;
                            })}
                        </div>
                    </div>
                )}

                {activeTab === 'history' && (
                    <div className="tab-content history-view">
                        <header className="content-header">
                            <div><h1>Historique d’activité</h1><p>Suivez les mouvements importants du réseau Pleiade.</p></div>
                            <strong className="history-count">{visibleActivities.length} événement(s)</strong>
                        </header>
                        <div className="orders-toolbar glass-card">
                            <label className="order-search"><Search size={17}/><input value={activitySearch} onChange={e => setActivitySearch(e.target.value)} placeholder="Rechercher une activité" /></label>
                            <div className="period-filters">
                                {['all', 'day', 'week', 'month', 'year'].map(period => <button key={period} className={activityPeriod === period ? 'active' : ''} onClick={() => setActivityPeriod(period)}><CalendarDays size={15}/>{({ all: 'Tout', day: 'Jour', week: 'Semaine', month: 'Mois', year: 'Année' })[period]}</button>)}
                            </div>
                        </div>
                        <div className="activity-list glass-card">
                            {visibleActivities.length === 0 ? <p className="empty-state">Aucune activité pour cette période.</p> : visibleActivities.map(activity => <article className="activity-row" key={activity.id}>
                                <div className={`activity-marker ${activity.type.toLowerCase()}`}><Activity size={16}/></div>
                                <div className="activity-copy"><strong>{activity.title}</strong><span>{activity.detail}</span></div>
                                <div className="activity-meta"><b>{activity.type}</b><span>{activity.date ? activity.date.toLocaleString('fr-FR') : 'Date en attente'}</span></div>
                            </article>)}
                        </div>
                    </div>
                )}

                {/* VUE FORMATIONS */}
                {activeTab === 'formations' && <Formation />}

                {/* VUE TÉMOIGNAGES */}
                {activeTab === 'testimonials' && (
                    <div className="tab-content">
                        <header className="content-header">
                            <div><span className="eyebrow">Voix du réseau</span><h1>Témoignages des boutiques</h1><p>Les retours qui racontent l’expérience Pleiade.</p></div>
                            <div className="testimonial-admin-total"><strong>{testimonials.length}</strong><span>avis publiés</span></div>
                        </header>
                        <div className="testimonial-admin-grid">
                            {testimonials.length === 0 ? <div className="testimonial-empty glass-card"><MessageSquare size={28}/><h3>Aucun témoignage pour le moment</h3><p>Les retours de vos partenaires apparaîtront ici.</p></div> : testimonials.map(testimonial => (
                                <div className="testimonial-admin-card glass-card" key={testimonial.id}>
                                    <div className="testimonial-card-header">
                                        <div className="testimonial-author-mark">{(testimonial.shopName || 'B')[0].toUpperCase()}</div><div><h4>{testimonial.shopName || 'Boutique Pleiade'}</h4><span className="testimonial-card-label">Partenaire vérifié</span></div>
                                        <button 
                                            className="icon-btn delete" 
                                            title="Supprimer le témoignage"
                                            onClick={() => deleteDoc(doc(db, "testimonials", testimonial.id))}
                                        >
                                            <Trash2 size={16}/>
                                        </button>
                                    </div>
                                    <p className="testimonial-comment">{testimonial.comment}</p>
                                    {testimonial.adminReply && <div className="testimonial-admin-reply"><strong>Réponse Pleiade</strong><p>{testimonial.adminReply}</p></div>}
                                    <div className="testimonial-admin-actions"><button className="testimonial-share-btn" onClick={() => shareTestimonial(testimonial)}><Share2 size={15}/> Partager</button><div className="testimonial-reply-box"><input value={testimonialReplies[testimonial.id] || ''} onChange={e => setTestimonialReplies(current => ({ ...current, [testimonial.id]: e.target.value }))} placeholder="Répondre au boutiquier..." maxLength="300" /><button onClick={() => replyToTestimonial(testimonial)} disabled={!testimonialReplies[testimonial.id]?.trim()}>Répondre</button></div></div>
                                    <div className="testimonial-card-footer">
                                        <span>{testimonial.createdAt?.toDate?.().toLocaleDateString('fr-FR') || 'Date récente'}</span><span className="testimonial-quote-mark">“</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* VUE ÉQUIPE (CAROUSEL RÉARRANGÉ) */}
                {activeTab === 'team' && (
                    <div className="tab-content team-center">
                         <header className="content-header">
                            <h1>Notre Équipe</h1>
                            <button className="primary-btn" onClick={() => setShowRecruitModal(true)}>
                                <UserPlus size={18}/> Recruter
                            </button>
                        </header>
                        <div className="carousel-wrapper">
                            <button onClick={prevMember} className="nav-circle"><ChevronLeft/></button>
                            {equipe.length > 0 ? (
                                <div className="profile-card glass-card">
                                    <button className="profile-image-button" onClick={() => displayedMember && setZoomedMember(displayedMember)} title="Agrandir la photo">
                                        {displayedMember?.img ? <img src={displayedMember.img} alt={displayedMember.name} /> : <User size={54}/>} 
                                    </button>
                                    <h3>{displayedMember?.name}</h3>
                                    <p>{displayedMember?.role}</p>
                                </div>
                            ) : (
                                <div className="profile-card glass-card">
                                    <p>Aucun membre d'équipe à afficher.</p>
                                </div>
                            )}
                            <button onClick={nextMember} className="nav-circle"><ChevronRight/></button>
                        </div>
                        <div className="team-list glass-card">
                            <div className="panel-heading"><div><span className="eyebrow">Annuaire</span><h2>Agents et responsabilités</h2></div><span className="team-count">{equipe.length} membres</span></div>
                            <div className="team-table">
                                {equipe.map(member => (
                                    <div className="team-row" key={member.id || member.name}>
                                        <button className="team-avatar" onClick={() => setZoomedMember(member)} title="Agrandir la photo">
                                            {member.img ? <img src={member.img} alt={member.name} /> : <User size={18}/>} 
                                        </button>
                                        <div className="team-member-name"><strong>{member.name}</strong><span>{member.email || 'Agent Pleiade'}</span></div>
                                        <span className="role-badge">{member.role || 'Agent'}</span>
                                        <span className="agent-status"><span></span> Actif</span>
                                        <div className="team-actions">
                                            <button className="icon-btn" onClick={() => handleDownloadMemberCard(member)} title="Télécharger la carte"><Download size={16}/></button>
                                            {member.id && <button className="icon-btn" onClick={() => handleEditAgent(member)} title="Modifier l’agent"><Pencil size={16}/></button>}
                                            {member.id && <button className="icon-btn delete" onClick={() => handleDeleteAgent(member)} title="Supprimer l’agent"><Trash2 size={16}/></button>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* VUE ANALYSES */}
                {activeTab === 'analytics' && (
                    <div className="tab-content">
                        <header className="content-header">
                            <div><h1>Analyses du Réseau</h1><p>Performances et croissance des franchises. Rapport hebdomadaire prévu chaque samedi.</p></div>
                            <button className="primary-btn" onClick={handleDownloadWeeklyReport}><Download size={17}/> Télécharger le rapport</button>
                        </header>
                        <div className="analytics-grid">
                            <div className="chart-container glass-card">
                                <h3>Santé du réseau</h3>
                                <div className="donut-chart-wrapper">
                                    <div className="donut-chart" style={{"--percentage": santeReseau}}>
                                        <span>{santeReseau}%</span>
                                    </div>
                                </div>
                                <div className="chart-legend">
                                    <p><span className="legend-dot active"></span> Actives: {boutiquesActives}</p>
                                    <p><span className="legend-dot inactive"></span> Inactives: {totalBoutiques - boutiquesActives}</p>
                                </div>
                            </div>
                            <div className="chart-container glass-card growth-chart">
                                <div className="chart-title-row"><div><span className="eyebrow">7 derniers jours</span><h3>Croissance du réseau</h3></div><TrendingUp className="gold" size={20}/></div>
                                <div className="growth-summary"><strong>{growthRevenueLabel}</strong><span>{growthOrders} commande(s) sur 7 jours</span></div>
                                <div className="growth-bars" aria-label="Évolution des ventes sur les sept derniers jours">
                                    {growthData.map(day => <div className="growth-bar-column" key={day.label}><span className="growth-value">{day.count}</span><div className="growth-bar-track"><div className="growth-bar-fill" style={{ height: `${Math.max(day.revenue ? 8 : 0, (day.revenue / maxGrowthRevenue) * 100)}%` }} /></div><span>{day.label}</span></div>)}
                                </div>
                            </div>
                            <button onClick={nextMember} className="nav-circle"><ChevronRight/></button>
                        </div>
                        <section className="shop-performance glass-card">
                            <div className="panel-heading"><div><span className="eyebrow">Performance commerciale</span><h2>Résultats par boutique</h2></div><Store className="gold" size={20}/></div>
                            <div className="performance-table">
                                <div className="performance-head"><span>Boutique</span><span>Commandes</span><span>Clients</span><span>Articles</span><span>Chiffre d’affaires</span></div>
                                {shopStats.length === 0 ? <p className="empty-state">Aucune boutique enregistrée.</p> : shopStats.map(shop => <div className="performance-row" key={shop.id}><strong>{shop.name}</strong><span>{shop.orders}</span><span>{shop.customers}</span><span>{shop.products}</span><strong className="order-price">{shop.revenueLabel}</strong></div>)}
                            </div>
                        </section>
                    </div>
                )}

                {/* VUE CERTIFICATS (maintenant dans l'admin) */}
                {activeTab === 'certificats' && <Certificat user={currentAdmin} />}

            </main>

            {/* MODAL MODERNE */}
            {showForm && (
                <div className="modal-backdrop" onClick={() => setShowForm(false)}>
                    <div className="modal-content glass-card" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Nouvelle Franchise</h2>
                            <button className="close-modal-btn" onClick={() => setShowForm(false)}><X size={20}/></button>
                        </div>
                        <form className="modal-form" onSubmit={handleCreateShop} autoComplete="off">
                            <div className="form-field"><Building size={16}/><input type="text" placeholder="Nom de la boutique" value={newShop.name} onChange={e => setNewShop({...newShop, name: e.target.value})} required /></div>
                            <div className="form-field"><Mail size={16}/><input type="email" placeholder="Email administratif" value={newShop.email} onChange={e => setNewShop({...newShop, email: e.target.value})} required /></div>
                            <div className="form-field"><KeyRound size={16}/><input type="password" placeholder="Mot de passe : 6+ caractères, A-z, chiffre, symbole" value={newShop.password} onChange={e => setNewShop({...newShop, password: e.target.value})} minLength="6" required /></div>
                            <div className="form-field"><Phone size={16}/><input type="tel" placeholder="Téléphone (optionnel)" value={newShop.phone} onChange={e => setNewShop({...newShop, phone: e.target.value})} /></div>
                            <div className="form-field"><MapPin size={16}/><input type="text" placeholder="Adresse (optionnel)" value={newShop.address} onChange={e => setNewShop({...newShop, address: e.target.value})} /></div>
                            <div className="form-group">
                                <label htmlFor="shop-image-upload" className="file-upload-label">
                                    {shopImagePreview ? (
                                        <img src={shopImagePreview} alt="Aperçu boutique" className="image-preview" style={{width: '100%', height: '100%', objectFit: 'cover'}}/>
                                    ) : (
                                        <div className="file-upload-placeholder">
                                            <Store size={24}/>
                                            <span>Image de la boutique</span>
                                        </div>
                                    )}
                                </label>
                                <input 
                                    id="shop-image-upload"
                                    type="file"
                                    className="file-input-hidden"
                                    accept="image/*"
                                    onChange={handleShopImageChange}
                                />
                            </div>
                            <div className="modal-btns">
                                <button type="button" onClick={() => setShowForm(false)} className="cancel-btn">Annuler</button>
                                <button type="submit" className="confirm-btn" disabled={isSubmitting}>
                                    Confirmer la Création
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {subscriptionShop && (
                <div className="modal-backdrop" onClick={() => setSubscriptionShop(null)}>
                    <div className="modal-content glass-card compact-modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header"><h2>Ajouter une durée</h2><button className="close-modal-btn" onClick={() => setSubscriptionShop(null)}><X size={20}/></button></div>
                        <p className="modal-description">{subscriptionShop.name} • durée actuelle : {subscriptionShop.daysLeft} jours</p>
                        <form className="modal-form" onSubmit={addSubscriptionDays} autoComplete="off">
                            <div className="form-field"><Clock size={16}/><input type="number" min="1" max="3650" value={subscriptionDays} onChange={e => setSubscriptionDays(e.target.value)} required /><span>jours</span></div>
                            <div className="modal-btns"><button type="button" className="cancel-btn" onClick={() => setSubscriptionShop(null)}>Annuler</button><button type="submit" className="confirm-btn"><Plus size={16}/> Ajouter</button></div>
                        </form>
                    </div>
                </div>
            )}

            {editingShop && (
                <div className="modal-backdrop" onClick={() => setEditingShop(null)}>
                    <div className="modal-content glass-card" onClick={e => e.stopPropagation()}>
                        <div className="modal-header"><h2>Modifier la boutique</h2><button className="close-modal-btn" onClick={() => setEditingShop(null)}><X size={20}/></button></div>
                        <form className="modal-form" onSubmit={updateShopDetails} autoComplete="off">
                            <div className="form-field"><Building size={16}/><input value={editingShop.name} onChange={e => setEditingShop({...editingShop, name: e.target.value})} placeholder="Nom" required /></div>
                            <div className="form-field"><Mail size={16}/><input type="email" value={editingShop.email} onChange={e => setEditingShop({...editingShop, email: e.target.value})} placeholder="Email" required /></div>
                            <div className="form-field"><Phone size={16}/><input value={editingShop.phone} onChange={e => setEditingShop({...editingShop, phone: e.target.value})} placeholder="Téléphone" /></div>
                            <div className="form-field"><MapPin size={16}/><input value={editingShop.address} onChange={e => setEditingShop({...editingShop, address: e.target.value})} placeholder="Adresse" /></div>
                            <div className="modal-btns"><button type="button" className="cancel-btn" onClick={() => setEditingShop(null)}>Annuler</button><button type="submit" className="confirm-btn">Enregistrer</button></div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL RECRUTEMENT */}
            {showRecruitModal && (
                <div className="modal-backdrop" onClick={() => setShowRecruitModal(false)}>
                    <div className="modal-content glass-card" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Créer un compte agent</h2>
                            <button className="close-modal-btn" onClick={() => setShowRecruitModal(false)}><X size={20}/></button>
                        </div>
                        <form className="modal-form" onSubmit={handleRecruitAdmin} autoComplete="off">
                                     <div className="form-field"><UserPlus size={16}/><input type="text" placeholder="Nom de l'agent" value={newAdmin.name} onChange={e => setNewAdmin({...newAdmin, name: e.target.value})} required /></div>
                                     <div className="form-field"><Mail size={16}/><input type="email" placeholder="E-mail de connexion" value={newAdmin.email} onChange={e => setNewAdmin({...newAdmin, email: e.target.value})} required={!editingAgent} /></div>
                                      <div className="form-field"><KeyRound size={16}/><input type="password" placeholder="Mot de passe : 6+ caractères, A-z, chiffre, symbole" value={newAdmin.code} onChange={e => setNewAdmin({...newAdmin, code: e.target.value})} minLength="6" required /></div>
                                      <div className="form-field"><Shield size={16}/><select value={newAdmin.role} onChange={e => setNewAdmin({...newAdmin, role: e.target.value})} aria-label="Rôle de l'agent">
                                          <option>Admin</option><option>Caissier</option><option>Manager</option><option>Chargé de demandes de partenariat</option><option>Développeur</option><option>Designer</option>
                                      </select></div>
                            <div className="form-group">
                                <label htmlFor="admin-image-upload" className="file-upload-label">
                                    {imagePreview ? (
                                        <img src={imagePreview} alt="Aperçu" className="image-preview"/>
                                    ) : (
                                        <div className="file-upload-placeholder">
                                            <UserPlus size={24}/>
                                            <span>Photo de profil</span>
                                        </div>
                                    )}
                                </label>
                                <input 
                                    id="admin-image-upload"
                                    type="file"
                                    className="file-input-hidden"
                                    accept="image/*"
                                    onChange={handleImageChange}
                                />
                            </div>
                            <div className="modal-btns">
                                <button type="button" onClick={() => setShowRecruitModal(false)} className="cancel-btn">Annuler</button>
                                <button type="submit" className="confirm-btn" disabled={isSubmitting}>
                                    Recruter
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {zoomedMember && (
                <div className="image-lightbox" onClick={() => setZoomedMember(null)}>
                    <div className="image-lightbox-content" onClick={e => e.stopPropagation()}>
                        <button className="close-modal-btn" onClick={() => setZoomedMember(null)}><X size={22}/></button>
                        {zoomedMember.img ? <img src={zoomedMember.img} alt={zoomedMember.name} /> : <User size={100}/>}
                        <h2>{zoomedMember.name}</h2><p>{zoomedMember.role || 'Agent Pleiade'}</p>
                    </div>
                </div>
            )}

            {/* MODAL PROFIL ADMIN */}
            {showProfileModal && (
                <div className="modal-backdrop" onClick={() => setShowProfileModal(false)}>
                    <div className="modal-content glass-card" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Modifier mon Profil</h2>
                            <button className="close-modal-btn" onClick={() => setShowProfileModal(false)}><X size={20}/></button>
                        </div>
                        <form className="modal-form" onSubmit={handleUpdateProfile} autoComplete="off">
                            <div className="form-field"><UserPlus size={16}/><input type="text" placeholder="Nouveau Nom" value={profileData.newName} onChange={e => setProfileData({...profileData, newName: e.target.value})} required /></div> {/* Changed 'code' to 'password' */}
                            <div className="form-field"><KeyRound size={16}/><input type="password" placeholder="Nouveau Mot de passe" value={profileData.code} onChange={e => setProfileData({...profileData, code: e.target.value})} /></div>
                            <div className="form-group">
                                <label htmlFor="profile-image-upload" className="file-upload-label">
                                    {profileImagePreview ? (
                                        <img src={profileImagePreview} alt="Aperçu Profil" className="image-preview"/>
                                    ) : (
                                        <div className="file-upload-placeholder">
                                            <UserPlus size={24}/>
                                            <span>Nouvelle photo</span>
                                        </div>
                                    )}
                                </label>
                                <input id="profile-image-upload" type="file" className="file-input-hidden" accept="image/*" onChange={handleProfileImageChange} />
                            </div>
                            <div className="modal-btns">
                                <button type="button" onClick={() => setShowProfileModal(false)} className="cancel-btn">Annuler</button>
                                <button type="submit" className="confirm-btn" disabled={isSubmitting}>
                                    Mettre à jour
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}