import React, { useState, useEffect, useRef } from 'react';
import { Search, Plus, Trash2, Edit, User, MessageCircle, Mail, DollarSign, Briefcase, GraduationCap, Download, X, MapPin, Calendar, Info, ArrowLeft, Camera, Lock, Eye, Clock, QrCode, AlertTriangle, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { db } from "./firebase"; // Correction: ajout de getDocs et where
import { auth } from "./firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { getDefaultAdminAccount } from "./auth/defaultAccounts";
import { collection, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp, query, orderBy, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import jsPDF from 'jspdf'; 
import autoTable from 'jspdf-autotable';
import "./formation.css";
import { compressImage } from "./utils/compressImage";

ChartJS.register(ArcElement, Tooltip, Legend);

export default function Formation({ user, setAuthUser }) {
  const navigate = useNavigate();
  const [inscrits, setInscrits] = useState([]); // This should ideally be loaded from a database
  const [searchTerm, setSearchTerm] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [selectedInscrit, setSelectedInscrit] = useState(null);
  const [showImageModal, setShowImageModal] = useState({ open: false, src: '', name: '' });
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: '' });
  const [confirmModal, setConfirmModal] = useState({ show: false, title: '', message: '', onConfirm: null });
  const [trainingBanner, setTrainingBanner] = useState(null);
  const [adminLogin, setAdminLogin] = useState({ name: "", password: "" }); // Changed 'code' to 'password' for consistency
  const initialFormState = {
    nom: "", mail: "", whatsapp: "", naissance: "", adresse: "", genre: "Masculin", experience: "", 
    formation: "Programmation Web", 
    montant: "46000", devise: "CDF",
    photo: null, paye: false
  };
  const [formData, setFormData] = useState(initialFormState);
  const [isRegistered, setIsRegistered] = useState(localStorage.getItem('pleiade_registered') === 'true');
  const [editingId, setEditingId] = useState(null);
  const isAdmin = user?.role === 'admin';

  // --- CONSTANTES DE PAIEMENT ---
  const TAUX_USD_FC = 2300;
  const TOTAL_FORMATION_USD = 20;
  const TOTAL_FORMATION_FC = TOTAL_FORMATION_USD * TAUX_USD_FC;

  // Fonction pour afficher les notifications "toast"
  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: '', type: '' });
    }, 3000); // Le toast disparaît après 3 secondes
  };

  // --- NOUVEAU: Modal de confirmation ---
  const showConfirm = (title, message, onConfirm) => {
    setConfirmModal({ show: true, title, message, onConfirm });
  };

  const handleConfirm = () => {
    if (confirmModal.onConfirm) {
      confirmModal.onConfirm();
    }
    setConfirmModal({ show: false, title: '', message: '', onConfirm: null });
  };

  const handleCancelConfirm = () => {
    setConfirmModal({ show: false, title: '', message: '', onConfirm: null });
  };


  // Chargement des données Firebase (Inscrits + Affiche)
  useEffect(() => {
    const q = query(collection(db, "inscriptions_formation"), orderBy("createdAt", "desc"));
    const unsubscribeInscrits = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setInscrits(data);
    });

    const loadBanner = async () => {
      const bannerRef = doc(db, "settings", "training_banner");
      const snap = await getDoc(bannerRef);
      if (snap.exists()) setTrainingBanner(snap.data().image);
    };

    loadBanner();
    return () => unsubscribeInscrits();
  }, []);

  const SUPER_ADMINS = [
      { name: "david", displayName: "Dev shilla", img: "../PXL_20260430_160706369.PORTRAIT~2.jpg" },
      { name: "toussaint", displayName: "Toussaint Anderson", img: "../toussaint.jpg"},
      { name: "ben", displayName: "Ir Ben", img: "../ben.jpg"},
      { name: "obed", displayName: "Agisha Obed", img: "../obed1.jpg"},
      { name: "jean", displayName: "Ir Jean-jacques", img: "../18d138527734460189ef3c0938e4cefe.jpg" },
      { name: "benite", displayName: "Benite Shamamba", img: "../benite.jpg"},
      { name: "aseri", displayName: "Ir aseri", img: "../180330e426664b2a9d27c3a4432c22a7.jpg"}
    ];

  useEffect(() => {
    // If not admin and already registered, show login modal
    if (!isAdmin && isRegistered) {
      setShowLoginModal(true);
    }
  }, [isAdmin, isRegistered]);

  const handleAdminCheck = () => {
    setShowLoginModal(true);
  };

  const handleOpenAddModal = () => {
    resetForm();
    setShowModal(true);
  };

  const resetForm = () => {
    setFormData(initialFormState);
    setEditingId(null);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();

    // 1. Vérification des super-admins (liste locale)
    try {
        const defaultAccount = getDefaultAdminAccount(adminLogin.name);
        if (!defaultAccount) {
          showToast("Utilisez la connexion Admin de l’accueil pour ce compte.");
          return;
        }
        const account = await signInWithEmailAndPassword(auth, defaultAccount.email, adminLogin.password);
        const token = await account.user.getIdTokenResult(true);
        if (token.claims.role !== 'admin') throw new Error('missing-admin-role');
        const user = { role: 'admin', name: account.user.displayName || defaultAccount.name, uid: account.user.uid };
        localStorage.setItem("user", JSON.stringify(user));
        setAuthUser(user);
        setShowLoginModal(false);
    } catch (err) {
        showToast(err.message === 'missing-admin-role' ? "Ce compte n’a pas le rôle administrateur Firebase." : "Nom ou mot de passe incorrect.");
    }
  };

  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  const calculateReste = (montant, devise) => {
    const montantPaye = parseInt(montant, 10) || 0;

    // Convertir le montant payé en FC pour le calcul
    const montantPayeEnFC = devise === 'USD' ? montantPaye * TAUX_USD_FC : montantPaye;

    const resteEnFC = TOTAL_FORMATION_FC - montantPayeEnFC;
    const resteEnUSD = resteEnFC / TAUX_USD_FC;

    return { fc: resteEnFC, usd: resteEnUSD };
  };

  const amountDue = formData.devise === 'USD' ? TOTAL_FORMATION_USD : TOTAL_FORMATION_FC;
  const resteAPayer = calculateReste(formData.montant, formData.devise);
  
  const handleAddInscrit = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        // Mode Modification
        const docRef = doc(db, "inscriptions_formation", editingId);
        const { id, ...updateData } = formData;
        await updateDoc(docRef, { ...updateData, resteAPayer: resteAPayer.fc > 0 ? `${resteAPayer.fc.toLocaleString('fr-FR')} FC` : '0 FC', updatedAt: serverTimestamp() });
        showToast("Inscription modifiée avec succès !", "success");
      } else {
        // Mode Nouvelle Inscription
        const currentYear = new Date().getFullYear().toString().slice(-2);
        const matricule = `PT${currentYear}-${Math.floor(1000 + Math.random() * 9000)}`;
        
        const { id, ...cleanData } = formData;
        const newInscrit = {
          ...cleanData,
          matricule,
          resteAPayer: resteAPayer.fc > 0 ? `${resteAPayer.fc.toLocaleString('fr-FR')} FC` : '0 FC',
          dateHeure: new Date().toLocaleString(),
          createdAt: serverTimestamp()
        };
        await addDoc(collection(db, "inscriptions_formation"), newInscrit);
        showToast("Inscription réussie !", "success");
        generatePNG(newInscrit);
      }
      setShowModal(false);
      setEditingId(null);
    } catch (err) {
      console.error("Erreur Firebase:", err);
      showToast("Erreur lors de l'enregistrement.", "error");
    }

    if (user?.role !== 'admin') {
      localStorage.setItem('pleiade_registered', 'true');
      setIsRegistered(true);
    }
  };

  const handleShowInfo = (p) => {
    setSelectedInscrit(p);
    setShowInfoModal(true);
  };

  const handleEdit = (p) => {
    const { id, ...data } = p;
    setFormData(data);
    setEditingId(p.id);
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!id) return;
    showConfirm("Confirmation de Suppression", "Voulez-vous vraiment supprimer cette inscription ? Cette action est irréversible.", async () => {
      try {
        const docRef = doc(db, "inscriptions_formation", id);
        await deleteDoc(docRef);
        showToast("Inscription supprimée.", "success");
      } catch (err) {
        console.error("Erreur suppression:", err);
        showToast("Erreur lors de la suppression.", "error");
      }
    });
  };

  const handleFileChange = async (e, target) => {
    const file = e.target.files[0];
    if (file) {
      const base64 = await compressImage(file, 1280, 0.72);
      if (base64) {
        if (base64.length > 1000000) {
          showToast("L'image est trop lourde (> 1Mo).", "error");
          return;
        }
        if (target === 'banner') {
          setTrainingBanner(base64);
          // Sauvegarder dans Firebase pour que ça ne disparaisse pas
          await setDoc(doc(db, "settings", "training_banner"), { image: base64 });
        } else {
          setFormData({ ...formData, photo: base64 });
        }
      }
    }
  };

  const generatePNG = (person) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    // Dimensions
    const width = 500;
    const height = 300;
    canvas.width = width;
    canvas.height = height;

    // Arrière-plan
    const bgImage = new Image();
    bgImage.crossOrigin = "anonymous";
    bgImage.src = "https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=500&auto=format&fit=crop&q=60"; // Image de fond pro
    
    bgImage.onload = () => {
        // Fond noir simple pour un look plus corporate
        ctx.fillStyle = "#0a0a0a";
        ctx.fillRect(0, 0, width, height);

        // Vague de fond dorée subtile
        ctx.strokeStyle = "rgba(212, 175, 55, 0.2)";
        ctx.lineWidth = 60;
        ctx.beginPath();
        ctx.moveTo(-50, 150);
        ctx.quadraticCurveTo(width / 2, 50, width + 50, 150);
        ctx.stroke();

        // Bordure fine
        ctx.strokeStyle = "rgba(212, 175, 55, 0.5)";
        ctx.lineWidth = 2;
        ctx.strokeRect(5, 5, width - 10, height - 10);
        
        // Logo Pleiade
        const logo = new Image();
        logo.src = "../LOGO1.png"; // Assurez-vous que le chemin est correct
        logo.onload = () => {
            ctx.drawImage(logo, 20, 20, 40, 40);

            // Titre
            ctx.fillStyle = "white";
            ctx.font = "bold 20px Montserrat, sans-serif";
            ctx.textAlign = "left";
            ctx.fillText("PLEIADE ACADEMY", 70, 40);
            ctx.font = "12px Montserrat, sans-serif";
            ctx.fillStyle = "#ccc";
            ctx.fillText("CARTE DE MEMBRE OFFICIELLE", 70, 60);

            // Informations du membre
            ctx.fillStyle = "white";
            ctx.font = "bold 22px Montserrat, sans-serif";
            ctx.fillText(person.nom.toUpperCase(), 30, 130);

            ctx.font = "14px Montserrat, sans-serif";
            ctx.fillStyle = "#d4af37";
            ctx.fillText(person.formation, 30, 160);

            ctx.fillStyle = "white";
            ctx.font = "14px 'Courier New', Courier, monospace";
            ctx.fillText(`MATRICULE: ${person.matricule}`, 30, 190);

            // Devise
            ctx.font = "italic 12px 'Times New Roman', serif";
            ctx.fillStyle = "#aaa";
            ctx.textAlign = "center";
            ctx.fillText("« Les talents d'aujourd'hui, les leaders de demain. »", width / 2, height - 20);

            // QR Code
            const qrCodeImg = new Image();
            qrCodeImg.crossOrigin = "anonymous"; // Correction pour le téléchargement
            qrCodeImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=https://pleiade-tech.web.app&bgcolor=0a0a0a&color=d4af37`;
            qrCodeImg.onload = () => {
                ctx.drawImage(qrCodeImg, width - 120, height - 150, 100, 100);
                
                // Téléchargement
                const link = document.createElement('a');
                link.download = `carte-membre-${person.nom}.png`;
                link.href = canvas.toDataURL();
                link.click();
            };
        };
    };
  };

  const handleDownloadImage = (url, name) => {
    fetch(url).then(res => res.blob()).then(blob => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `pleiade-admin-${name}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    const tableColumn = ["#ID", "Nom", "Formation", "Montant Payé", "Reste à Payer", "Statut"];
    const tableRows = [];

    filteredList.forEach(inscrit => {
        const montantPayeEnFC = (inscrit.devise === 'USD' ? parseInt(inscrit.montant) * TAUX_USD_FC : parseInt(inscrit.montant));
        const status = getPaymentStatus(montantPayeEnFC);

        const inscritData = [
            inscrit.matricule,
            inscrit.nom,
            inscrit.formation,
            `${parseInt(inscrit.montant).toLocaleString('fr-FR')} ${inscrit.devise}`,
            inscrit.resteAPayer,
            status.text
        ];
        tableRows.push(inscritData);
    });

    autoTable(doc, {
        head: [tableColumn],
        body: tableRows,
        startY: 50,
        theme: 'grid',
        headStyles: { fillColor: [212, 175, 55], textColor: [0, 0, 0] },
        styles: { font: 'Montserrat', fontStyle: 'normal' },
        didDrawPage: function (data) {
            // En-tête
            doc.setFontSize(20);
            doc.setTextColor(40);
            doc.setFont('Montserrat', 'bold');
            doc.text("Liste des Inscrits - Pleiade Academy", data.settings.margin.left, 22);

            // Totaux
            doc.setFontSize(11);
            doc.setFont('Montserrat', 'normal');
            doc.text(`Total Payé: ${totalPaye.toLocaleString('fr-FR')} FC`, data.settings.margin.left, 35);
            doc.text(`Total Restant: ${totalReste.toLocaleString('fr-FR')} FC`, data.settings.margin.left + 70, 35);

            // Pied de page
            const pageCount = doc.internal.getNumberOfPages();
            doc.setFontSize(10);
            doc.text(`Page ${data.pageNumber} sur ${pageCount}`, data.settings.margin.left, doc.internal.pageSize.height - 10);
            doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, doc.internal.pageSize.width - data.settings.margin.right, doc.internal.pageSize.height - 10, { align: 'right' });
        }
    });

    doc.save(`pleiade-inscrits-${new Date().toISOString().slice(0,10)}.pdf`);
    showToast("PDF généré avec succès !", "success");
  };

  const filteredList = inscrits.filter(i => 
    i.nom.toLowerCase().includes(searchTerm.toLowerCase()) || 
    i.matricule?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    i.mail?.toLowerCase().includes(searchTerm.toLowerCase()) // mail can be undefined
  );

  // Calcul des totaux dynamiques
  const totalPaye = filteredList.reduce((acc, curr) => {
    const montant = parseInt(curr.montant || 0);
    const montantEnFC = curr.devise === 'USD' ? montant * TAUX_USD_FC : montant;
    return acc + montantEnFC;
  }, 0);

  const totalReste = filteredList.reduce((acc, curr) => {
    const reste = parseInt(curr.resteAPayer?.replace(/\D/g, '') || 0);
    return acc + reste;
  }, 0);

  const getPaymentStatus = (montantPayeEnFC) => {
    if (montantPayeEnFC >= TOTAL_FORMATION_FC) {
        return { text: 'Payé', className: 'status-paid' };
    }
    if (montantPayeEnFC > 0) {
        return { text: 'Partiel', className: 'status-partial' };
    }
    return { text: 'Non payé', className: 'status-unpaid' };
  };

  // --- NOUVEAU: Préparation des données pour le graphique ---
  const formationCounts = inscrits.reduce((acc, inscrit) => {
    const formation = inscrit.formation || 'Non spécifié';
    acc[formation] = (acc[formation] || 0) + 1;
    return acc;
  }, {});

  const chartData = {
    labels: Object.keys(formationCounts),
    datasets: [
      {
        label: 'Inscrits',
        data: Object.values(formationCounts),
        backgroundColor: [
          'rgba(212, 175, 55, 0.7)', // Gold
          'rgba(90, 90, 90, 0.7)',
          'rgba(255, 255, 255, 0.7)',
          'rgba(248, 180, 73, 0.7)',
          'rgba(63, 185, 80, 0.7)',
          'rgba(88, 166, 255, 0.7)',
        ],
        borderColor: '#050505',
        borderWidth: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top',
        labels: { color: '#f5f5f5' }
      },
    },
  };


  return (
    <div className="formation-page-wrapper centered-flex">
       <button className="back-button-top-left" onClick={() => navigate('/')} type="button">
          <ArrowLeft size={20} />
        </button>

       {/* Composant Toast pour les notifications */}
       <div id="snow-animation-container"></div>

       {confirmModal.show && (
        <div className="modal-overlay">
          <div className="modal-card mini-modal confirm-modal">
            <h3><AlertTriangle size={20} /> {confirmModal.title}</h3>
            <p>{confirmModal.message}</p>
            <div className="confirm-actions">
              <button onClick={handleCancelConfirm} className="btn-cancel">Annuler</button>
              <button onClick={handleConfirm} className="btn-confirm-danger">Confirmer</button>
            </div>
          </div>
        </div>
       )}
       {toast.show && (
        <div className={`toast-notification ${toast.type} show`}>
          {toast.message}
        </div>
      )}

      <div className="formation-centered-container">
        <header className="formation-header">
          <h1 className="bold-title">INSCRIPTION ACADÉMIE PLEIADE</h1>
        </header>

        <div className="membres-scroll-horizontal text-center-mobile">
          <h3 className="section-title text-center">NOS MEMBRES FONDATEURS</h3>
          <div className="horizontal-container">
            {SUPER_ADMINS.map((admin, i) => (
              <div key={admin.displayName + i} className="membre-card-story" onClick={() => setShowImageModal({ open: true, src: admin.img, name: admin.displayName })}>
                <img src={admin.img || `https://i.pravatar.cc/150?u=${admin.displayName}`} alt={admin.displayName} />
                <div className="membre-name-overlay">{admin.displayName.toUpperCase()}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="section-divider"></div>

        <section className="formation-banner-section">
           <div className="large-training-frame" onClick={() => fileInputRef.current.click()}>
             {trainingBanner ? <img src={trainingBanner} className="banner-img" /> : <div className="banner-placeholder"><Camera size={40}/> Cliquez pour ajouter l'affiche</div>}
             <input type="file" ref={fileInputRef} hidden onChange={(e) => handleFileChange(e, 'banner')} />
           </div>
        </section>

        <div className="action-bar-container">
          <div className="search-box">
            <Search size={18} />
            <input 
              type="text" 
              placeholder="Recherche par ID, Nom ou Mail..." 
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button className="plus-btn" onClick={() => (isAdmin || !isRegistered) ? handleOpenAddModal() : handleAdminCheck()}>
            <Plus size={24} />
          </button>
          {isAdmin && (
            <button className="export-btn" onClick={exportPDF} title="Exporter en PDF">
              <FileText size={20} />
            </button>)}
        </div>

        {/* Table des Inscrits - Visible seulement si Admin ou débloqué */}
        {(isAdmin || !isRegistered || !showLoginModal) && ( // Show if admin, or not registered, or registered but admin logged in
          <>
            <div className="stats-grid-formation">
              <div className="stat-card-formation glass-card">
                <h3>Total Payé</h3>
                <p className="stat-value gold">{totalPaye.toLocaleString('fr-FR')} FC
                  <span className="stat-sub-value"> / {(totalPaye / TAUX_USD_FC).toFixed(2)} $</span>
                </p>
              </div>
              <div className="stat-card-formation glass-card">
                <h3>Total Restant</h3>
                <p className="stat-value red">{totalReste.toLocaleString('fr-FR')} FC
                  <span className="stat-sub-value"> / {(totalReste / TAUX_USD_FC).toFixed(2)} $</span>
                </p>
              </div>
            </div>

            <div className="inscrits-table-container glass-card">
              <table className="inscrits-table">
                <thead>
                  <tr>
                    <th>#ID</th><th className="desk-only">Photo</th><th>Nom Complet</th><th>Payé</th><th>Reste</th><th>Statut</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredList.map(p => {
                    const montantPayeEnFC = (p.devise === 'USD' ? parseInt(p.montant) * TAUX_USD_FC : parseInt(p.montant));
                    const status = getPaymentStatus(montantPayeEnFC);
                    return (
                      <tr key={p.id || p.matricule}>
                        <td>{p.matricule}</td>
                        <td className="desk-only"><img src={p.photo || 'https://i.pravatar.cc/40'} className="table-avatar" /></td>
                        <td>{p.nom}</td>
                        <td>{`${parseInt(p.montant).toLocaleString('fr-FR')} ${p.devise}`}</td>
                        <td className={p.resteAPayer === '0 FC' ? 'text-gold-bold' : 'text-danger'}>{p.resteAPayer}</td>
                        <td><span className={`status-badge ${status.className}`}>{status.text}</span></td>
                        <td className="actions-cell">
                        <button onClick={() => handleShowInfo(p)} title="Infos" className="action-info"><Info size={18}/></button>
                        <button onClick={() => generatePNG(p)} title="Télécharger Badge" className="action-download"><Download size={18}/></button>
                        <button onClick={() => handleEdit(p)} title="Modifier" className="action-edit"><Edit size={18}/></button>
                        <button className="del-btn action-delete" onClick={() => p.id && handleDelete(p.id)} title="Supprimer"><Trash2 size={18}/></button>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* --- NOUVEAU: Conteneur pour le graphique --- */}
            <div className="chart-container-formation glass-card">
              <h3>Répartition par Formation</h3>
              {inscrits.length > 0 ? 
                <Doughnut data={chartData} options={chartOptions} /> : 
                <p className="no-data-message">Aucune donnée pour afficher le graphique.</p>}
            </div>

        {/* Image Viewer Modal */}
        {showImageModal.open && (
            <div className="modal-overlay" onClick={() => setShowImageModal({ open: false, src: '', name: '' })}>
                <div className="image-viewer-modal" onClick={e => e.stopPropagation()}>
                    <img src={showImageModal.src} alt={`Photo de ${showImageModal.name}`} />
                    <div className="image-viewer-actions">
                        <h3>{showImageModal.name}</h3>
                        <button onClick={() => handleDownloadImage(showImageModal.src, showImageModal.name)} className="btn-submit gold-btn">
                            <Download size={18} /> Télécharger
                        </button>
                    </div>
                    <button className="close-btn" onClick={() => setShowImageModal({ open: false, src: '', name: '' })}><X /></button>
                </div>
            </div>
        )}

        {/* Login Modal for Security */}
        {showLoginModal && (
          <div className="modal-overlay">
            <div className="modal-card mini-modal">
              <h3><Lock size={20}/> CONNEXION REQUISE</h3>
              <p>Seul l'administrateur peut accéder à la liste des inscrits.</p>
              <form onSubmit={handleLoginSubmit} className="login-form-mini" autoComplete="off">
                <div className="input-group"><User size={18}/><input placeholder="Nom Admin" onChange={e => setAdminLogin({...adminLogin, name: e.target.value})}/></div>
                <div className="input-group"><Lock size={18}/><input type="password" placeholder="Code Secret" onChange={e => setAdminLogin({...adminLogin, password: e.target.value})}/></div>
                <button type="submit" className="btn-submit gold-btn">S'AUTHENTIFIER</button>
              </form>
            </div>
          </div>
        )}

        {/* Registration Modal */}
        {showModal && (
          <div className="modal-overlay">
            <div className="modal-card full-form">
              <button className="close-btn" onClick={() => { setShowModal(false); setEditingId(null); }}><X /></button>
              <h3>{editingId ? "Modifier l'inscription" : "Nouvelle Inscription"}</h3>
              <form onSubmit={handleAddInscrit} autoComplete="off">
                <div className="form-grid">
                  <div className="input-group"><User size={18}/><input placeholder="Nom Complet" required value={formData.nom} onChange={e => setFormData({...formData, nom: e.target.value})} /></div>
                  <div className="input-group"><Mail size={18}/><input type="email" placeholder="Adresse Mail" required value={formData.mail} onChange={e => setFormData({...formData, mail: e.target.value})} /></div>
                  <div className="input-group"><MessageCircle size={18}/><input placeholder="Numéro WhatsApp" required value={formData.whatsapp} onChange={e => setFormData({...formData, whatsapp: e.target.value})} /></div>
                  <div className="input-group"><Calendar size={18}/><input type="date" title="Date de Naissance" required value={formData.naissance} onChange={e => setFormData({...formData, naissance: e.target.value})} /></div>
                  <div className="input-group"><MapPin size={18}/><input placeholder="Adresse Complète" required value={formData.adresse} onChange={e => setFormData({...formData, adresse: e.target.value})} /></div>
                  <div className="input-group select-group">
                    <User size={18}/>
                    <select title="Genre" value={formData.genre} onChange={e => setFormData({...formData, genre: e.target.value})}>
                      <option>Masculin</option><option>Féminin</option>
                    </select>
                  </div>
                  
                  <div className="input-group">
                    <DollarSign size={18}/>
                    <input type="number" placeholder="Montant Payé" value={formData.montant} onChange={e => setFormData({...formData, montant: e.target.value})} min="0" max={amountDue} required />
                    <select className="devise-select" value={formData.devise} onChange={e => setFormData({...formData, devise: e.target.value})}>
                        <option value="CDF">CDF</option>
                        <option value="USD">USD</option>
                    </select>
                  </div>
                  <div className="training-price-note">Formation : <strong>20 USD</strong> ou <strong>46 000 CDF</strong> <span>(taux : 1 USD = 2 300 CDF)</span></div>

                  <div className="input-group select-group">
                    <GraduationCap size={18}/>
                    <select title="Choix de la Formation" value={formData.formation} onChange={e => setFormData({...formData, formation: e.target.value})}>
                      <option value="Programmation">Programmation</option>
                      <option value="Adobe Photoshop">Adobe Photoshop</option>
                      <option value="Initiation en Informatique">Initiation en Informatique</option>
                      <option value="Informatique Bureautique">Informatique Bureautique</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Anglais">Anglais</option>
                      <option value="Montage Vidéo">Montage Vidéo</option>
                      <option value="Cyber Sécurité">Cyber Sécurité</option>
                    </select>
                  </div>

                  <div className="input-group readonly-group">
                    <input 
                      value={`Reste: ${resteAPayer.fc > 0 ? resteAPayer.fc.toLocaleString('fr-FR') : 0} FC / ${resteAPayer.usd > 0 ? resteAPayer.usd.toFixed(2) : 0} $`} 
                      readOnly 
                      className="readonly-field" />
                  </div>
                  <div className="input-group file-upload-group">
                     <label htmlFor="photo-upload" className="file-upload-label-styled">
                        <Camera size={16}/>
                        <span>{formData.photo ? "Photo chargée" : "Choisir une photo"}</span>
                     </label>
                     <input id="photo-upload" type="file" hidden onChange={(e) => handleFileChange(e, 'photo')} />
                  </div>


                </div>
                <button type="submit" className="btn-submit gold-btn">VALIDER & GÉNÉRER CARTE</button>
              </form>
            </div>
          </div>
        )}
        
        {/* Modal d'Information Moderne Premium */}
        {showInfoModal && selectedInscrit && (
          <div className="modal-overlay" onClick={() => setShowInfoModal(false)}>
            <div className="modal-card info-modal" onClick={e => e.stopPropagation()}>
              <div className="scan-line"></div>
              <button className="close-btn" onClick={() => setShowInfoModal(false)}><X /></button>
              <div className="info-header">
                <div className="info-avatar">
                  <img src={selectedInscrit.photo || 'https://i.pravatar.cc/150'} alt="Profil" />
                </div>
                <h2>{selectedInscrit.nom}</h2>
                <span className="info-id">MATRICULE : {selectedInscrit.matricule}</span>
              </div>
              <div className="info-body">
                <div className="info-row"><Mail size={16}/> <span>{selectedInscrit.mail}</span></div>
                <div className="info-row"><MessageCircle size={16}/> <span>{selectedInscrit.whatsapp}</span></div>
                <div className="info-row"><Calendar size={16}/> <span>Né(e) le {selectedInscrit.naissance}</span></div>
                <div className="info-row"><MapPin size={16}/> <span>{selectedInscrit.adresse}</span></div>
                <div className="info-row"><GraduationCap size={16}/> <span>{selectedInscrit.formation}</span></div>
                <div className="info-row"><DollarSign size={16}/> <span>Montant Payé : <b className="text-gold-bold">{`${parseInt(selectedInscrit.montant).toLocaleString('fr-FR')} ${selectedInscrit.devise}`}</b></span></div>
                <div className="info-row"><Info size={16}/> <span>Reste à Payer : <b className="text-danger">{selectedInscrit.resteAPayer}</b></span></div>
                <div className="info-row"><Clock size={16}/> <span>Inscrit le {selectedInscrit.dateHeure}</span></div>
              </div>
            </div>
          </div>
        )}

        {/* Canvas caché pour le PNG */}
        <canvas ref={canvasRef} width="500" height="300" style={{display: 'none'}}></canvas>
      </div>
    </div>
  );
}