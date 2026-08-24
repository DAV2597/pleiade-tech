import React, { useState, useEffect, useRef } from "react";
import { collection, query, where, getDocs, onSnapshot, doc, getDoc, updateDoc, arrayUnion, addDoc, serverTimestamp, orderBy } from "firebase/firestore";
import { auth, db } from "../../firebase";
import "../styles/Messagerie.css";
import { compressImage } from "../../utils/compressImage";
import {
  FiSearch,
  FiMoreVertical,
  FiPaperclip,
  FiSmile,
  FiSend,
  FiPhone,
  FiVideo,
  FiUserPlus
} from "react-icons/fi";

export default function Messagerie() {
  const [allContacts, setAllContacts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [isMobileChat, setIsMobileChat] = useState(false);
  const [showAddContactModal, setShowAddContactModal] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(null);
  const [createName, setCreateName] = useState('');
  const [groups, setGroups] = useState([]);
  const [communities, setCommunities] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusImage, setStatusImage] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [contactCountryCode, setContactCountryCode] = useState('+243');
  const [error, setError] = useState('');

  const messagesEndRef = useRef(null);
  const currentUser = auth.currentUser;

  useEffect(() => {
    if (currentUser) {
      const userDocRef = doc(db, "users", currentUser.uid);
      
      const unsubscribe = onSnapshot(userDocRef, async (userDoc) => {
        if (userDoc.exists()) {
          const userData = userDoc.data();
          const contactUIDs = userData.contacts || [];
          
          if (contactUIDs.length > 0) {
            const contactsQuery = query(collection(db, "users"), where("uid", "in", contactUIDs));
            const contactsSnap = await getDocs(contactsQuery);
            const contactsData = contactsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setAllContacts(contactsData);
            if (!selected && contactsData.length > 0) {
              setSelected(contactsData[0]);
            }
          } else {
            setAllContacts([]);
          }
        }
      });

      return () => unsubscribe();
    }
  }, [currentUser, selected]);

  useEffect(() => {
    if (!currentUser) return undefined;
    const unsubscribeGroups = onSnapshot(query(collection(db, 'groups'), where('members', 'array-contains', currentUser.uid)), snapshot => setGroups(snapshot.docs.map(groupDoc => ({ id: groupDoc.id, ...groupDoc.data() }))));
    const unsubscribeCommunities = onSnapshot(query(collection(db, 'communities'), where('members', 'array-contains', currentUser.uid)), snapshot => setCommunities(snapshot.docs.map(communityDoc => ({ id: communityDoc.id, ...communityDoc.data() }))));
    const unsubscribeStatuses = onSnapshot(collection(db, 'statuses'), snapshot => {
      const now = Date.now();
      setStatuses(snapshot.docs.map(statusDoc => ({ id: statusDoc.id, ...statusDoc.data() })).filter(status => status.expiresAt?.toDate?.().getTime() > now).sort((a, b) => (b.createdAt?.toDate?.().getTime() || 0) - (a.createdAt?.toDate?.().getTime() || 0)));
    });
    return () => { unsubscribeGroups(); unsubscribeCommunities(); unsubscribeStatuses(); };
  }, [currentUser]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: "smooth",
        });
    }, [messages]);

  useEffect(() => {
    if (selected && currentUser) {
      const conversationId = [currentUser.uid, selected.id].sort().join('_');
      const messagesRef = collection(db, "conversations", conversationId, "messages");
      const q = query(messagesRef, orderBy("timestamp", "asc"));

      const unsubscribe = onSnapshot(q, (querySnapshot) => {
        const msgs = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setMessages(msgs);
      });

      return () => unsubscribe();
    }
  }, [selected, currentUser]);

 const sendMessage = async () => {
    if (!message.trim() || !currentUser || !selected) return;

    const conversationId = [currentUser.uid, selected.id].sort().join('_');
    const messagesRef = collection(db, "conversations", conversationId, "messages");

    await addDoc(messagesRef, {
      text: message,
      sender: currentUser.uid,
      timestamp: serverTimestamp(),
    });

    setMessage("");
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    setError('');

    if (!newContactEmail.trim() && !newContactPhone.trim()) {
      setError("Saisissez une adresse e-mail ou un numéro de téléphone.");
      return;
    }
    
    const usersRef = collection(db, "users");
    const normalizedPhone = newContactPhone.replace(/\D/g, '').replace(/^0+/, '');
    if (newContactPhone && (normalizedPhone.length < 8 || normalizedPhone.length > 12)) {
      setError("Le numéro doit être valide et ne doit pas commencer par 0.");
      return;
    }
    
    try {
      const snapshots = [];
      if (newContactEmail.trim()) snapshots.push(await getDocs(query(usersRef, where("email", "==", newContactEmail.trim()))));
      if (newContactPhone.trim()) snapshots.push(await getDocs(query(usersRef, where("phone", "==", `${contactCountryCode}${normalizedPhone}`))));
      const matchingDocs = snapshots.flatMap(snapshot => snapshot.docs);
      
      if (matchingDocs.length === 0) {
        setError("Aucun utilisateur trouvé avec cette adresse e-mail.");
        return;
      }
      
      const userToAdd = matchingDocs[0].data();
      
      if (userToAdd.uid === currentUser.uid) {
        setError("Vous ne pouvez pas vous ajouter vous-même.");
        return;
      }

      const currentUserRef = doc(db, "users", currentUser.uid);
      const contactRef = doc(db, "users", userToAdd.uid);
      await updateDoc(currentUserRef, {
        contacts: arrayUnion(userToAdd.uid)
      });
      await updateDoc(contactRef, {
        contacts: arrayUnion(currentUser.uid)
      });

      setNewContactEmail('');
      setNewContactPhone('');
      setContactCountryCode('+243');
      setShowAddContactModal(false);

    } catch (err) {
      console.error(err);
      setError("Erreur lors de l'ajout du contact.");
    }
  };

  const openCreateModal = (type) => {
    setShowActionMenu(false);
    setCreateName('');
    setShowCreateModal(type);
  };

  const handleCreateSpace = async (e) => {
    e.preventDefault();
    if (!currentUser || !createName.trim()) return;
    const type = showCreateModal;
    await addDoc(collection(db, type === 'group' ? 'groups' : 'communities'), {
      name: createName.trim(), ownerUid: currentUser.uid, members: [currentUser.uid], createdAt: serverTimestamp()
    });
    setCreateName('');
    setShowCreateModal(null);
  };

  const handleCreateStatus = async (e) => {
    e.preventDefault();
    if (!currentUser || (!statusText.trim() && !statusImage)) return;
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    await addDoc(collection(db, 'statuses'), { text: statusText.trim(), image: statusImage, ownerUid: currentUser.uid, ownerName: currentUser.displayName || currentUser.email || 'Utilisateur', createdAt: serverTimestamp(), expiresAt });
    setStatusText('');
    setStatusImage('');
    setShowStatusModal(false);
  };

  const callSelectedContact = () => {
    if (!selected?.phone) return window.alert('Aucun numéro de téléphone enregistré pour ce contact.');
    window.location.href = `tel:${selected.phone}`;
  };
  
    const handleSendImage = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

      const base64Image = file.type.startsWith('image/')
        ? await compressImage(file, 1280, 0.72)
        : await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
      
      if (!currentUser || !selected) return;

      const conversationId = [currentUser.uid, selected.id].sort().join('_');
      const messagesRef = collection(db, "conversations", conversationId, "messages");

      await addDoc(messagesRef, {
        text: base64Image,
        fileName: file.name,
        fileType: file.type,
        sender: currentUser.uid,
        timestamp: serverTimestamp(),
        type: file.type.startsWith('image/') ? 'image' : 'file',
      });
    e.target.value = '';
  };

  return (
    <div className={`messagerie ${isMobileChat ? "open" : ""}`}>
      {showAddContactModal && (
        <div className="add-contact-modal">
          <form onSubmit={handleAddContact} autoComplete="off">
            <h2>Ajouter un nouveau contact</h2>
            {error && <p className="error-message">{error}</p>}
            <div className="input-group">
              <label htmlFor="newContactEmail">Adresse e-mail</label>
              <input
                type="email"
                id="newContactEmail"
                placeholder="Entrez l'adresse e-mail"
                value={newContactEmail}
                onChange={(e) => setNewContactEmail(e.target.value)}
              />
            </div>
            <div className="input-group">
              <label htmlFor="contact-country">Téléphone du contact</label>
              <div className="contact-phone-row">
                <select id="contact-country" value={contactCountryCode} onChange={(e) => setContactCountryCode(e.target.value)} aria-label="Code pays">
                  <option value="+243">🇨🇩 +243 RDC</option>
                  <option value="+33">🇫🇷 +33 France</option>
                  <option value="+32">🇧🇪 +32 Belgique</option>
                  <option value="+1">🇺🇸 +1 USA</option>
                </select>
                <input type="tel" value={newContactPhone} onChange={(e) => setNewContactPhone(e.target.value)} placeholder="Sans 0 initial" autoComplete="off" />
              </div>
            </div>
            <div className="modal-actions">
              <button type="submit" className="btn-add">Ajouter</button>
              <button type="button" className="btn-cancel" onClick={() => setShowAddContactModal(false)}>Annuler</button>
            </div>
          </form>
        </div>
      )}

      {showCreateModal && (
        <div className="add-contact-modal">
          <form onSubmit={handleCreateSpace} autoComplete="off">
            <h2>{showCreateModal === 'group' ? 'Nouveau groupe' : 'Nouvelle communauté'}</h2>
            <div className="input-group"><label htmlFor="space-name">Nom</label><input id="space-name" value={createName} onChange={e => setCreateName(e.target.value)} placeholder="Donnez un nom" required /></div>
            <div className="modal-actions"><button type="submit" className="btn-add">Créer</button><button type="button" className="btn-cancel" onClick={() => setShowCreateModal(null)}>Annuler</button></div>
          </form>
        </div>
      )}

      {showStatusModal && (
        <div className="add-contact-modal"><form onSubmit={handleCreateStatus} autoComplete="off"><h2>Nouveau statut</h2><div className="input-group"><label htmlFor="status-text">Votre message</label><textarea id="status-text" value={statusText} onChange={e => setStatusText(e.target.value)} placeholder="Partager une actualité..." /></div><div className="input-group"><label htmlFor="status-image">Image du statut</label><input id="status-image" type="file" accept="image/*" onChange={async e => { const file = e.target.files[0]; if (!file) return; setStatusImage(await compressImage(file, 1280, 0.72)); e.target.value = ''; }} /></div>{statusImage && <img className="status-image-preview" src={statusImage} alt="Aperçu du statut" />}<div className="modal-actions"><button type="submit" className="btn-add">Publier 48 h</button><button type="button" className="btn-cancel" onClick={() => setShowStatusModal(false)}>Annuler</button></div></form></div>
      )}

      {/* ===================== SIDEBAR ===================== */}

      <div className="sidebar">

        <div className="sidebar-header">

          <div className="logo">
            <span className="logo-circle">P</span>

            <div>
              <h2>Pléiade</h2>
              <small>Messagerie</small>
            </div>

          </div>
          
          <div className="add-contact-btn" onClick={() => setShowActionMenu(current => !current)}>
             <FiUserPlus size={22} title="Ajouter un contact" />
          </div>

          {showActionMenu && (
            <div className="messaging-create-menu">
              <button onClick={() => { setShowActionMenu(false); setShowAddContactModal(true); }}>Nouveau contact</button>
              <button onClick={() => openCreateModal('group')}>Nouveau groupe</button>
              <button onClick={() => openCreateModal('community')}>Nouvelle communauté</button>
            </div>
          )}

        </div>

        <div className="search">

          <FiSearch />

          <input
            type="text"
            placeholder="Rechercher..."
          />

        </div>

        <div className="contact-list">

          <div className="messaging-section-heading"><span>Statuts récents</span><button onClick={() => setShowStatusModal(true)}>+ Statut</button></div>
          {statuses.slice(0, 6).map(status => <div className="status-item" key={status.id}><div className="status-avatar">{(status.ownerName || 'U')[0].toUpperCase()}</div><div><strong>{status.ownerName}</strong>{status.image && <img className="status-image" src={status.image} alt="Statut partagé" />}<p>{status.text}</p></div></div>)}
          {(groups.length > 0 || communities.length > 0) && <div className="messaging-section-heading"><span>Mes espaces</span></div>}
          {groups.map(group => <div className="space-item" key={`group-${group.id}`}><span className="space-icon">G</span><strong>{group.name}</strong><small>Groupe</small></div>)}
          {communities.map(community => <div className="space-item" key={`community-${community.id}`}><span className="space-icon">C</span><strong>{community.name}</strong><small>Communauté</small></div>)}

          {allContacts.map((contact) => (

            <div
              key={contact.id}
              className={`contact ${
                selected?.id === contact.id ? "active" : ""
              }`}
              onClick={() => {

                    setSelected(contact);

                    if (window.innerWidth < 900) {

                        setIsMobileChat(true);

                    }

                }}
            >

              <div className="avatar-box">

                <img
                  src={contact.photoURL || `https://i.pravatar.cc/150?u=${contact.id}`}
                  alt={contact.name || 'Contact'}
                />

              </div>

              <div className="contact-info">

                <div className="top">

                  <h4>{contact.name}</h4>

                </div>

              </div>

            </div>

          ))}

        </div>

      </div>

      {/* ===================== CHAT ===================== */}

      <div className="chat">
        {selected ? (
          <>
            <div className="chat-header">
              {isMobileChat && (
                <button
                  className="back-btn"
                  onClick={() => setIsMobileChat(false)}
                >
                  ←
                </button>
              )}

              <div className="user">
                <img
                  src={selected.photoURL || `https://i.pravatar.cc/150?u=${selected.id}`}
                  alt={selected.name || 'Contact'}
                />
                <div>
                  <h3>{selected.name}</h3>
                </div>
              </div>

              <div className="actions">
                <button onClick={callSelectedContact} title="Appeler"><FiPhone /></button>
                <button title="Rechercher dans la conversation"><FiSearch /></button>
              </div>
            </div>

            <div className="chat-body">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`message ${
                    msg.sender === currentUser.uid ? "me" : "them"
                  }`}
                >
                  <div className="bubble">
                    {msg.type === 'image' ? (
                      <img src={msg.text} alt="Image envoyée" style={{ maxWidth: '100%', borderRadius: '10px' }} />
                    ) : msg.type === 'file' ? (
                      <a className="message-file" href={msg.text} download={msg.fileName || 'document'} target="_blank" rel="noreferrer">📎 {msg.fileName || 'Document envoyé'}</a>
                    ) : (
                      <p>{msg.text}</p>
                    )}
                    <span>{msg.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef}></div>
            </div>

            <div className="chat-footer">
              <FiSmile className="footer-icon" />
              <input
                type="file"
                id="file-input"
                style={{ display: "none" }}
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                onChange={handleSendImage}
              />
              <label htmlFor="file-input">
                <FiPaperclip className="footer-icon" />
              </label>
              <input
                type="text"
                placeholder="Écrire un message..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              />
              <button onClick={sendMessage} title="Envoyer">
                <FiSend />
              </button>
            </div>
          </>
        ) : (
          <div className="no-chat-selected">
            <h2>Sélectionnez une conversation pour commencer à discuter</h2>
          </div>
        )}
      </div>
    </div>
  );
}
