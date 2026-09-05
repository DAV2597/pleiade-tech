import React, { useState, useEffect, useRef } from 'react';
import { Award, Upload, Plus, X, FileDown, Palette } from 'lucide-react';
import html2canvas from 'html2canvas';
import { db } from "../../firebase";
import { collection, onSnapshot } from "firebase/firestore";
import jsPDF from 'jspdf';
import "../../formation.css";

export default function Certificat() {
  const certRef = useRef(null);
  const [showModal, setShowModal] = useState(false);
  const [members, setMembers] = useState([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const defaultText = "A complété avec succès le programme de formation de haut niveau intitulé :";

  const [certData, setCertData] = useState({
    nom: "",
    date: new Date().toISOString().split('T')[0],
    titreFormation: "",
    titreCertificat: "CERTIFICAT DE MÉRITE",
    organisme: "PLEIADE ACADEMY",
    signataire: "Le Directeur Général",
    couleur: "#d4af37",
    logo: null,
    corpsTexte: defaultText,
    lieu: "Bukavu"
  });

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "inscriptions_formation"), (snapshot) => {
      setMembers(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => unsubscribe();
  }, []);

  const handleFile = (e, field) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setCertData(current => ({ ...current, [field]: reader.result }));
      reader.readAsDataURL(file);
    }
  };

  const handleMemberSelect = (e) => {
    const selectedId = e.target.value;
    if (!selectedId) return;
    const selected = members.find(m => m.id === selectedId);
    if (selected) {
      setCertData(current => ({
        ...current,
        nom: selected.nom,
        titreFormation: selected.formation
      }));
    }
  };

  const handleDownloadPdf = async () => {
    if (!certRef.current) return;
    setIsGenerating(true);
    try {
      const canvas = await html2canvas(certRef.current, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
      pdf.save(`Certificat_Pleiade_${certData.nom || 'Membre'}.pdf`);
    } catch (error) {
      console.error('Erreur lors de la génération du PDF:', error);
      alert('Impossible de générer le PDF pour le moment.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="certificat-page-wrapper centered-flex">
      <div className="certificat-controls no-print">
        <div className="section-header" style={{ gap: '50px' }}>
          <h1>Gestion des Certificats</h1>
          <button className="primary-btn" onClick={() => setShowModal(true)}>
            <Plus size={18}/> Créer un Certificat
          </button>
        </div>
        <p className="certificate-helper">Composez, prévisualisez puis exportez un document prêt à imprimer.</p>
        <div className="certificate-actions download-btns-group">
          <button onClick={handleDownloadPdf} className="btn-print-cert btn-pdf-cert" disabled={isGenerating || !certData.nom || !certData.titreFormation}>
            <FileDown size={18} /> {isGenerating ? "..." : "PDF A4"}
          </button>
        </div>
      </div>

      {showModal && (
        <div className="modal-backdrop no-print" onClick={() => setShowModal(false)}>
          <div className="modal-content glass-card" style={{ maxWidth: '600px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Paramètres du Certificat</h2>
              <button className="close-modal-btn" onClick={() => setShowModal(false)}><X size={20}/></button>
            </div>
            <div className="modal-form">
              <div className="form-field">
                <select onChange={handleMemberSelect} value="">
                  <option value="">Sélectionner un membre inscrit...</option>
                  {members.map(m => <option key={m.id} value={m.id}>{m.nom} ({m.formation})</option>)}
                </select>
              </div>
              <div className="form-field"><input type="text" placeholder="Nom du membre" value={certData.nom} onChange={(e) => setCertData({...certData, nom: e.target.value})} /></div>
              <div className="form-field"><input type="text" placeholder="Titre de la formation" value={certData.titreFormation} onChange={(e) => setCertData({...certData, titreFormation: e.target.value})} /></div>
              <div className="form-field"><input type="text" placeholder="Titre du certificat" value={certData.titreCertificat} onChange={(e) => setCertData({...certData, titreCertificat: e.target.value})} /></div>
              <div className="form-field"><input type="text" placeholder="Nom de l'organisme" value={certData.organisme} onChange={(e) => setCertData({...certData, organisme: e.target.value})} /></div>
              <div className="form-field"><input type="text" placeholder="Nom du signataire" value={certData.signataire} onChange={(e) => setCertData({...certData, signataire: e.target.value})} /></div>
              <div className="form-field certificate-color-field"><Palette size={16}/><label htmlFor="certificate-color">Couleur principale</label><input id="certificate-color" type="color" value={certData.couleur} onChange={(e) => setCertData({...certData, couleur: e.target.value})} /></div>
              <div className="form-field"><input type="date" value={certData.date} onChange={(e) => setCertData({...certData, date: e.target.value})} /></div>
              <div className="form-field"><textarea placeholder="Texte de certification..." rows="3" value={certData.corpsTexte} onChange={(e) => setCertData({...certData, corpsTexte: e.target.value})} /></div>
              <div className="form-row">
                <label className="file-btn"><Upload size={14}/> Logo Pleiade <input type="file" accept="image/*" onChange={(e) => handleFile(e, 'logo')} hidden /></label>
              </div>
              <button className="confirm-btn" onClick={() => setShowModal(false)}>Générer l'Aperçu</button>
            </div>
          </div>
        </div>
      )}

      <div className="certificate-stage">
        <div className="certificate-stage-label no-print"><Award size={15}/> Aperçu haute définition</div>
        <div className="certificat-paper" id="certificat-print" ref={certRef}>
          <div className="certificat-border" style={{ borderColor: certData.couleur }}>
            <div className="rdc-header" style={{ '--certificate-accent': certData.couleur }}>
              <div className="pleiade-stamp certificate-identity">
                <div className="logo-round-container">
                  {certData.logo ? <img src={certData.logo} className="cert-logo-custom" style={{ borderColor: certData.couleur }} alt="Logo" /> : <Award size={50} color={certData.couleur} />}
                </div>
                <h2 className="company-name-cert">{certData.organisme}</h2>
                <p className="rdc-text-header">REPUBLIQUE DEMOCRATIQUE DU CONGO</p>
              </div>

              <div className="certificate-header-seal" style={{ borderColor: certData.couleur, color: certData.couleur }}>
                <Award size={30}/><span>FORMATION<br/>PROFESSIONNELLE</span>
              </div>
            </div>

            <section className="certificate-center">
              <p className="certificate-kicker" style={{ color: certData.couleur }}>ATTESTATION OFFICIELLE</p>
              <h1 className="cert-title text-center" style={{ color: certData.couleur }}>{certData.titreCertificat}</h1>
              <div className="certificate-rule" style={{ backgroundColor: certData.couleur }}></div>
              <p className="cert-text">Il est officiellement certifié que</p>
              <h2 className="cert-name-v2 text-center">{certData.nom.toUpperCase() || "[NOM DU RÉCIPIENDAIRE]"}</h2>
              <p className="cert-desc-text">{certData.corpsTexte}</p>
              <h3 className="cert-training-title text-center" style={{ borderColor: certData.couleur, color: certData.couleur }}>{certData.titreFormation || "Titre de la formation"}</h3>
            </section>

            <div className="cert-footer">
              <div className="signature-box">
                <p>L'Apprenti(e)</p>
                <div className="signature-line"></div>
                <span className="signature-label">SIGNATURE</span>
              </div>
              <div className="certificate-validation">
                <div className="signature-box director-signature-box">
                  <p>{certData.signataire}</p>
                  <div className="signature-wrap">
                    <img src="/sign.png" alt="Signature" className="certificate-signature" />
                  </div>
                  <span className="signature-label">SIGNATURE OFFICIELLE</span>
                </div>
                <div className="certificate-stamp-wrapper">
                  <img src="/cachet.png" alt="Cachet Pleiade" className="certificate-stamp" />
                  <span className="signature-label">CACHET OFFICIEL</span>
                </div>
              </div>
            </div>

            <div className="date-box-v2">
              Fait à {certData.lieu}, le {certData.date ? new Date(certData.date).toLocaleDateString('fr-FR', {
                day: 'numeric', month: 'long', year: 'numeric'
              }) : ""}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}