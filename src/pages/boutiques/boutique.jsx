// c:\Users\HP\Desktop\pleiade-tech\src\pages\boutique\boutique.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from "../../firebase";
import { doc, onSnapshot, collection, addDoc, serverTimestamp, query, where, orderBy, updateDoc, deleteDoc } from "firebase/firestore";
import { FaBell,FaPlus, FaSignOutAlt, FaMoneyBillWave, FaCheckDouble, FaEdit, FaTrash, FaTimes, FaBars, FaStar, FaStarHalfAlt, FaRegStar, FaCommentDots, FaWhatsapp, FaShareAlt, FaDownload } from 'react-icons/fa';
import "../styles/boutique.css";
import { compressImage } from "../../utils/compressImage";
export default function Boutique({ onLogout, user }) {
    const navigate = useNavigate();
    const shopId = user?.shopId;

    // State for navigation and modals from original admin panel
    const [activeTab, setActiveTab] = useState('accueil'); // Default to 'accueil'
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [showProductModal, setShowProductModal] = useState(false);
    const [showNotificationModal, setShowNotificationModal] = useState(false);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    
    // State for subscription
    const [isExpired, setIsExpired] = useState(false);
    const [daysLeft, setDaysLeft] = useState(0);
    const [subscriptionProgress, setSubscriptionProgress] = useState(100);

    // Hero Carousel State
    const heroImages = [
        "https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=1600&q=80",
        "https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=1600&q=80",
        "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1600&q=80"
    ];
    const [currentHeroIndex, setCurrentHeroIndex] = useState(0);

    // Add state for editing
    const [editingCategory, setEditingCategory] = useState(null);
    const [editingProduct, setEditingProduct] = useState(null);
    const [previewProduct, setPreviewProduct] = useState(null);

    // Form states
    const [newCategory, setNewCategory] = useState({ name: '', description: '', img: '', file: null });
    const [newProduct, setNewProduct] = useState({ name: '', description: '', price: '', discount: '', currency: 'USD', category: '', img: '', file: null });
    
    // Image Previews
    const [categoryImagePreview, setCategoryImagePreview] = useState(null);
    const [productImagePreview, setProductImagePreview] = useState(null);

    const [paymentInfo, setPaymentInfo] = useState({ shopName: user?.name || '', amount: '2$', transactionRef: '', phone: '' });
    // State for testimonials
    const [testimonials, setTestimonials] = useState([]);
    const [newTestimonial, setNewTestimonial] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const ordersInitialLoad = React.useRef(true);
    const [chatOrder, setChatOrder] = useState(null);
    const [chatMessages, setChatMessages] = useState([]);
    const [chatText, setChatText] = useState('');

    const shareTestimonial = async (testimonial) => {
        const text = `Témoignage de ${testimonial.shopName || 'notre partenaire'} : « ${testimonial.comment} »`;
        const shareUrl = `${window.location.origin}/#temoignages`;
        if (navigator.share) {
            await navigator.share({ title: 'Témoignage Pleiade', text, url: shareUrl });
            return;
        }
        await navigator.clipboard?.writeText(`${text} ${shareUrl}`);
        window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${shareUrl}`)}`, '_blank', 'noopener,noreferrer');
    };

    useEffect(() => {
        if (!shopId) return;
        
        if ("Notification" in window && Notification.permission !== "granted") {
            Notification.requestPermission();
        }

        // Vérifier l'état de l'abonnement de la boutique
        const checkStatus = onSnapshot(doc(db, "boutiques", shopId), (docSnapshot) => {
            if (docSnapshot.exists()) {
                const data = docSnapshot.data();

                let expiration;
                let subscriptionStart;
                const now = new Date();

                if (data.validUntil) {
                    expiration = data.validUntil.toDate();
                    subscriptionStart = new Date(expiration);
                    subscriptionStart.setDate(subscriptionStart.getDate() - 30);
                } else {
                    const dateCreation = data.createdAt?.toDate() || now;
                    subscriptionStart = dateCreation;
                    expiration = new Date(dateCreation);
                    expiration.setDate(expiration.getDate() + 30); // 30 jours gratuits
                }

                const totalDuration = expiration - subscriptionStart;
                const remainingDuration = Math.max(0, expiration - now);
                const currentDaysLeft = Math.ceil(remainingDuration / (1000 * 60 * 60 * 24));
                const progress = totalDuration > 0 ? (remainingDuration / totalDuration) * 100 : 0;

                setDaysLeft(currentDaysLeft);
                setSubscriptionProgress(Math.max(0, Math.min(100, progress)));

                if (!data.active || currentDaysLeft <= 0) {
                    setIsExpired(true);
                    setShowPaymentModal(true);
                    if (data.active && currentDaysLeft <= 0) {
                        updateDoc(doc(db, "boutiques", shopId), { active: false });
                    }
                } else {
                    setIsExpired(false);
                    setShowPaymentModal(false);
                }
            }
        });

        // Charger l’historique complet des commandes de la boutique
        const qOrders = query(
            collection(db, "orders"),
            where("shopId", "==", shopId),
            orderBy("createdAt", "desc")
        );

        const unsubOrders = onSnapshot(qOrders, (snapshot) => {
            const orders = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            setNotifications(orders);
            if (ordersInitialLoad.current) {
                ordersInitialLoad.current = false;
            } else if (snapshot.docChanges().some(change => change.type === 'added') && Notification.permission === 'granted') {
                new Notification('Pleiade • Nouvelle commande', { body: 'Une nouvelle commande est arrivée dans votre boutique.' });
            }
        });

        // Charger les catégories de la boutique
        const qCats = query(collection(db, "categories"), where("shopId", "==", shopId));
        const unsubCats = onSnapshot(qCats, (snapshot) => {
            setCategories(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        // Charger les produits de la boutique
        const qProds = query(collection(db, "products"), where("shopId", "==", shopId));
        const unsubProds = onSnapshot(qProds, (snapshot) => {
            setProducts(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        // Charger les témoignages
        const qTems = query(collection(db, "testimonials"), orderBy("createdAt", "desc"));
        const unsubTems = onSnapshot(qTems, (snapshot) => {
            setTestimonials(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        // Carousel Timer
        const interval = setInterval(() => {
            setCurrentHeroIndex((prev) => (prev + 1) % heroImages.length);
        }, 5000);

        return () => { checkStatus(); unsubOrders(); unsubCats(); unsubProds(); unsubTems(); clearInterval(interval); };
    }, [shopId, navigate]);
    
    // Data from user's code
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [notifications, setNotifications] = useState([]);

    const totalSalesByCurrency = products.reduce((totals, prod) => {
        const currency = prod.currency || 'USD';
        totals[currency] = (totals[currency] || 0) + Number(prod.discount || prod.price || 0);
        return totals;
    }, {});

    const handleLogout = () => {
        onLogout();
    };

    // --- Category Functions ---
    const openCategoryModal = (category = null) => {
        if (category) {
            setEditingCategory(category);
            setNewCategory({ ...category, file: null });
            setCategoryImagePreview(category.img || null);
        } else {
            setEditingCategory(null);
            setNewCategory({ name: '', description: '', img: '', file: null });
            setCategoryImagePreview(null);
        }
        setShowCategoryModal(true);
    };

    const closeCategoryModal = () => {
        setShowCategoryModal(false);
        setEditingCategory(null);
        setNewCategory({ name: '', description: '', img: '', file: null });
        setCategoryImagePreview(null);
    };
    const convertToBase64 = (file) => {
        return compressImage(file, 1280, 0.72);
    };

    const handleCategoryImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setNewCategory({...newCategory, file: file});
            setCategoryImagePreview(URL.createObjectURL(file));
        }
    };

    const handleProductImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setNewProduct({...newProduct, file: file});
            setProductImagePreview(URL.createObjectURL(file));
        }
    };


    const handleSaveCategory = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        let categoryData = { ...newCategory };

        const existingCategory = await getDocs(query(collection(db, 'categories'), where('shopId', '==', shopId), where('name', '==', (newCategory.name || '').trim())));
        if (!editingCategory && !existingCategory.empty) {
            alert('Cette catégorie existe déjà dans votre boutique.');
            setIsSubmitting(false);
            return;
        }

        if (categoryData.file) {
            const imageUrl = await convertToBase64(categoryData.file);
            categoryData.img = imageUrl;
        }
        delete categoryData.file;

        if (editingCategory) {
            // Update
            const categoryDoc = doc(db, "categories", editingCategory.id);
            await updateDoc(categoryDoc, categoryData);
        } else {
            // Create
            await addDoc(collection(db, "categories"), { ...categoryData, shopId });
        }
        setIsSubmitting(false);
        closeCategoryModal();
    };

    const handleDeleteCategory = async (categoryId) => {
        if (window.confirm("Êtes-vous sûr de vouloir supprimer cette catégorie ? Tous les produits de cette catégorie seront également affectés.")) {
            await deleteDoc(doc(db, "categories", categoryId));
        }
    };

    // --- Product Functions ---
    const openProductModal = (product = null) => {
        if (product) {
            setEditingProduct(product);
            setNewProduct({ ...product, file: null });
            setProductImagePreview(product.img || null);
        } else {
            setEditingProduct(null);
            setNewProduct({ name: '', description: '', price: '', discount: '', currency: 'USD', category: '', img: '', file: null });
            setProductImagePreview(null);
        }
        setShowProductModal(true);
    };

    const closeProductModal = () => {
        setShowProductModal(false);
        setEditingProduct(null);
        setNewProduct({ name: '', description: '', price: '', discount: '', currency: 'USD', category: '', img: '', file: null });
        setProductImagePreview(null);
    };

    const handleSaveProduct = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        let productData = { ...newProduct };
        productData.currency = productData.currency === 'CDF' ? 'CDF' : 'USD';

        const productName = (newProduct.name || '').trim();
        if (productName) {
            const existingProduct = await getDocs(query(collection(db, 'products'), where('shopId', '==', shopId), where('name', '==', productName)));
            if (!editingProduct && !existingProduct.empty) {
                alert('Ce produit existe déjà dans votre boutique.');
                setIsSubmitting(false);
                return;
            }
        }

        if (productData.file) {
            const imageUrl = await convertToBase64(productData.file);
            productData.img = imageUrl;
        }
        delete productData.file;

        if (editingProduct) {
            // Update
            const productDoc = doc(db, "products", editingProduct.id);
            await updateDoc(productDoc, productData);
        } else {
            // Create
            await addDoc(collection(db, "products"), { ...productData, shopId });
        }
        setIsSubmitting(false);
        closeProductModal();
    };

    const handleDeleteProduct = async (productId) => {
        if (window.confirm("Êtes-vous sûr de vouloir supprimer ce produit ?")) {
            await deleteDoc(doc(db, "products", productId));
        }
    };

    // --- Testimonial Functions ---
    const handleSaveTestimonial = async (e) => {
        e.preventDefault();
        if (newTestimonial.trim() === '') return;
        await addDoc(collection(db, "testimonials"), {
            comment: newTestimonial,
            shopId,
            shopName: user?.name,
            createdAt: serverTimestamp()
        });
        setNewTestimonial('');
    };

    const handlePaymentSubmit = async (e) => {
        e.preventDefault();
        // Enregistrer la demande de paiement
        await addDoc(collection(db, "payment_requests"), {
            ...paymentInfo,
            shopId,
            status: 'pending',
            createdAt: serverTimestamp()
        });
        
        // Simulation envoi mail
        window.open(`mailto:davidmakindu9@gmail.com?subject=Paiement Abonnement Boutique ${paymentInfo.shopName}&body=Preuve: ${paymentInfo.transactionRef}, Montant: ${paymentInfo.amount}`);
        // window.open(`mailto:davidmakindu88@gmail.com?subject=Paiement Abonnement Boutique ${paymentInfo.shopName}&body=Preuve: ${paymentInfo.transactionRef}, Montant: ${paymentInfo.amount}`);
        alert("Demande envoyée ! Veuillez envoyer l'argent via Airtel Money au 0995391926. Un administrateur activera votre compte après vérification.");
    };

    const markAsRead = async (notifId) => {
        await updateDoc(doc(db, "orders", notifId), { read: true });
        // Pour l'UI locale
        setNotifications(notifications.map(n => n.id === notifId ? { ...n, read: true } : n));
    };

    const handleDeleteNotification = async (e, notifId) => {
        e.stopPropagation(); // Prevent marking as read when deleting
        if (window.confirm("Voulez-vous vraiment supprimer cette notification ?")) {
            await deleteDoc(doc(db, "orders", notifId));
        }
    };

    const updateOrderStatus = async (orderId, status) => {
        await updateDoc(doc(db, "orders", orderId), { status });
        setNotifications(current => current.map(order => order.id === orderId ? { ...order, status } : order));
    };

    const contactClientOnWhatsApp = (order) => {
        const phone = (order.clientPhone || '').replace(/\D/g, '');
        if (!phone) return window.alert('Le numéro WhatsApp du client est absent.');
        const products = order.products?.map(product => `${product.name} x${product.qty}`).join(', ') || 'votre commande';
        const message = `Bonjour ${order.clientName || ''}, concernant votre commande chez ${user?.name || 'Pleiade'} : ${products}. Total : ${Number(order.total || 0).toLocaleString('fr-FR')} $. Nous pouvons échanger sur le prix et la livraison.`;
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    };

    const getOrderConversationId = (order) => `shop_${shopId}_client_${(order.clientUid || order.clientPhone || order.clientName || order.id).replace(/\W/g, '')}`;

    useEffect(() => {
        if (!chatOrder) return undefined;
        const messagesRef = collection(db, 'orderConversations', getOrderConversationId(chatOrder), 'messages');
        const unsubscribe = onSnapshot(query(messagesRef, orderBy('timestamp', 'asc')), snapshot => {
            setChatMessages(snapshot.docs.map(messageDoc => ({ id: messageDoc.id, ...messageDoc.data() })));
        });
        return () => unsubscribe();
    }, [chatOrder, shopId]);

    const sendOrderMessage = async (e) => {
        e.preventDefault();
        if (!chatText.trim() || !chatOrder) return;
        await addDoc(collection(db, 'orderConversations', getOrderConversationId(chatOrder), 'messages'), {
            text: chatText.trim(), sender: `shop:${shopId}`, timestamp: serverTimestamp(), orderId: chatOrder.id
        });
        setChatText('');
    };

    // --- Rating Helpers ---
    const calculateAverageRating = (ratings) => {
        if (!ratings || ratings.length === 0) return 0;
        const sum = ratings.reduce((a, b) => a + b, 0);
        return sum / ratings.length;
    };

    const StarRating = ({ rating }) => {
        const stars = [];
        for (let i = 1; i <= 5; i++) {
            if (i <= rating) {
                stars.push(<FaStar key={i} color="#ffc107" />);
            } else if (i === Math.ceil(rating) && !Number.isInteger(rating)) {
                stars.push(<FaStarHalfAlt key={i} color="#ffc107" />);
            } else {
                stars.push(<FaRegStar key={i} color="#e4e5e9" />);
            }
        }
        return <div className="star-rating">{stars}</div>;
    };

    const navLinks = (
        <ul>
            <li className={activeTab === 'accueil' ? 'active' : ''} onClick={() => { setActiveTab('accueil'); setIsSidebarOpen(false); }}>Accueil</li>
            <li className={activeTab === 'categories' ? 'active' : ''} onClick={() => { setActiveTab('categories'); setIsSidebarOpen(false); }}>Catégories</li>
            <li className={activeTab === 'produits' ? 'active' : ''} onClick={() => { setActiveTab('produits'); setIsSidebarOpen(false); }}>Produits</li>
            <li className={activeTab === 'commandes' ? 'active' : ''} onClick={() => { setActiveTab('commandes'); setIsSidebarOpen(false); }}>Commandes</li>
            <li className={activeTab === 'statistique' ? 'active' : ''} onClick={() => { setActiveTab('statistique'); setIsSidebarOpen(false); }}>Statistiques</li>
            <li className={activeTab === 'temoignages' ? 'active' : ''} onClick={() => { setActiveTab('temoignages'); setIsSidebarOpen(false); }}>Témoignages</li>
        </ul>
    );

    return (
        <div className={`store-wrapper ${isSidebarOpen ? 'sidebar-open' : ''}`}>
            {isSidebarOpen && <div className="sidebar-overlay" onClick={() => setIsSidebarOpen(false)}></div>}
            <nav className={`sidebar-nav ${isSidebarOpen ? 'open' : ''}`}>
                <div className="sidebar-header">
                    <span className="pleiade-logo">PLEIADE<span className="pleiade-platinum">TECH</span></span>
                    <button className="close-sidebar-btn" onClick={() => setIsSidebarOpen(false)}><FaTimes /></button>
                </div>
                {navLinks}
            </nav>

            <header className="store-header">
                <div className="header-content">
                    <button className="hamburger-btn" onClick={() => setIsSidebarOpen(true)}>
                        <FaBars />
                    </button>
                    <div className="store-brand" onClick={() => setActiveTab('accueil')}>
                        <div className="shop-owner-avatar">{user?.name ? user.name[0].toUpperCase() : 'B'}</div>
                        <span className="shop-name-header">{user?.name || 'Ma Boutique'}</span>
                    </div>
                    <nav className="store-nav">
                        {navLinks}
                    </nav>
                    <div className="header-actions">
                                <div className="subscription-status compact-control" title={`${subscriptionProgress.toFixed(0)}% restant`}>
                            <div className="progress-bar-container">
                                <div className="progress-bar" style={{ width: `${subscriptionProgress}%` }}></div>
                            </div>
                            <span className="days-left">{daysLeft} jrs restants</span>
                        </div>
                        <div className="notification-icon compact-control" title="Notifications" onClick={() => setShowNotificationModal(true)}>
                            <FaBell size={17} />
                            <span className="notification-badge">{notifications.filter(n => !n.read).length}</span>
                        </div>
                        <button className="action-btn compact-control" onClick={handleLogout} title="Déconnexion" aria-label="Se déconnecter">
                            <FaSignOutAlt size={17} />
                        </button>
                    </div>
                </div>
            </header>

            <main className="store-content">
                {/* Conditional Rendering based on activeTab */}

                {/* Accueil View */}
                {activeTab === 'accueil' && (
                    <>
                        <section className="hero-section">
                            {heroImages.map((img, index) => (
                                <div key={index} className={`hero-bg ${index === currentHeroIndex ? 'active' : ''}`} style={{ backgroundImage: `url(${img})` }}></div>
                            ))}
                            <div className="hero-overlay"></div>
                            <div className="hero-text">
                                <h1>ÉLÉGANCE & <span className="text-gold">LUXE</span></h1>
                                <p>Découvrez notre nouvelle collection exclusive pour la saison.</p>
                                <button className="btn-hero" onClick={() => setActiveTab('produits')}>VOIR LA COLLECTION</button>
                            </div>
                        </section>
                        <section className="content-section">
                            <div className="section-header">
                                <h2 className="section-title">Nos Univers</h2>
                            </div>
                            <div className="category-grid">
                                {categories.map(cat => (
                                    <div key={cat.id} className="category-card" style={{ backgroundImage: `url(${cat.img})` }}>
                                        <span className="category-name">{cat.name}</span>
                                        <div className="category-card-actions">
                                            <button onClick={(e) => { e.stopPropagation(); openCategoryModal(cat); }}><FaEdit /></button>
                                            <button onClick={(e) => { e.stopPropagation(); handleDeleteCategory(cat.id); }}><FaTrash /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                        <section className="content-section">
                            <div className="section-header">
                                <h2 className="section-title">Produits Tendances</h2>
                            </div>
                            <div className="product-grid">
                                {products.map(prod => (
                                    <div key={prod.id} className="product-card" onClick={() => setPreviewProduct(prod)}>
                                        <div className="product-image-container">
                                            <img src={prod.img} alt={prod.name} className="product-image" />
                                            <div className="edit-btn-container">
                                                <button className="edit-btn" onClick={(e) => { e.stopPropagation(); openProductModal(prod); }}><FaEdit /> Modifier</button>
                                                <button className="delete-btn" onClick={(e) => { e.stopPropagation(); handleDeleteProduct(prod.id); }}><FaTrash /></button>
                                            </div>
                                        </div>
                                        <div className="product-info">
                                            <div className="product-category">{prod.category}</div>
                                            <h3 className="product-name">{prod.name}</h3>
                                            <div className="product-rating">
                                                <StarRating rating={calculateAverageRating(prod.ratings)} />
                                                <span>({prod.ratings?.length || 0} avis)</span>
                                            </div>
                                            <div className="product-price">
                                                {prod.discount ? (
                                                    <>
                                                        <span className="new-price">{prod.discount} {prod.currency || 'USD'}</span>
                                                        <span className="old-price">{prod.price} {prod.currency || 'USD'}</span>
                                                    </>
                                                ) : (
                                                    <span className="new-price">{prod.price} {prod.currency || 'USD'}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </>
                )}

                {/* Categories View */}
                {activeTab === 'categories' && (
                    <section className="content-section">
                        <div className="section-header">
                            <h2 className="section-title">Mes Catégories</h2>
                            <button className="action-btn" onClick={() => openCategoryModal()}><span className='plus'><FaPlus /></span> <span className='btn-ajout'>Ajouter Catégorie</span></button>
                        </div>
                        <div className="category-grid">
                            {categories.map(cat => (
                                <div key={cat.id} className="category-card" style={{ backgroundImage: `url(${cat.img})` }}>
                                    <span className="category-name">{cat.name}</span>
                                    <div className="category-card-actions">
                                        <button onClick={(e) => { e.stopPropagation(); openCategoryModal(cat); }}><FaEdit /></button>
                                        <button onClick={(e) => { e.stopPropagation(); handleDeleteCategory(cat.id); }}><FaTrash /></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Products View */}
                {activeTab === 'produits' && (
                     <section className="content-section">
                        <div className="section-header">
                            <h2 className="section-title">Mes Produits</h2>
                            <button className="action-btn" onClick={() => openProductModal()}><span className='plus'><FaPlus /></span> <span className='btn-ajout'>Ajouter Produit</span></button>
                        </div>
                        <div className="product-grid">
                            {products.map(prod => (
                                    <div key={prod.id} className="product-card" onClick={() => setPreviewProduct(prod)}>
                                    <div className="product-image-container">
                                        <img src={prod.img} alt={prod.name} className="product-image" />
                                        <div className="edit-btn-container">
                                            <button className="edit-btn" onClick={(e) => { e.stopPropagation(); openProductModal(prod); }}><FaEdit /> Modifier</button>
                                            <button className="delete-btn" onClick={(e) => { e.stopPropagation(); handleDeleteProduct(prod.id); }}><FaTrash /></button>
                                        </div>
                                    </div>
                                    <div className="product-info">
                                        <div className="product-category">{prod.category}</div>
                                        <h3 className="product-name">{prod.name}</h3>
                                        <div className="product-rating">
                                            <StarRating rating={calculateAverageRating(prod.ratings)} />
                                            <span>({prod.ratings?.length || 0} avis)</span>
                                        </div>
                                        <div className="product-price">
                                            {prod.discount ? (
                                                <>
                                                        <span className="new-price">{prod.discount} {prod.currency || 'USD'}</span>
                                                        <span className="old-price">{prod.price} {prod.currency || 'USD'}</span>
                                                </>
                                            ) : (
                                                    <span className="new-price">{prod.price} {prod.currency || 'USD'}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {activeTab === 'commandes' && (
                    <section className="content-section orders-section-store">
                        <div className="section-header"><div><h2 className="section-title">Mes commandes</h2><p className="section-subtitle">Gérez les demandes reçues et informez vos clients.</p></div><span className="orders-count-store">{notifications.length} commande(s)</span></div>
                        <div className="store-orders-list">
                            {notifications.length === 0 ? <div className="empty-state-store">Aucune commande reçue.</div> : notifications.map(order => <article className="store-order-card glass-card" key={order.id}>
                                <div className="store-order-heading"><div><h3>{order.clientName || 'Client'}</h3><p>{order.clientPhone || 'Téléphone absent'} • {order.createdAt?.toDate?.().toLocaleString('fr-FR') || 'Date en attente'}</p></div><select value={order.status || 'pending'} onChange={e => updateOrderStatus(order.id, e.target.value)} aria-label="Statut de la commande">
                                    <option value="pending">En attente</option><option value="confirmed">Confirmée</option><option value="prepared">Préparée</option><option value="delivered">Livrée</option><option value="cancelled">Annulée</option>
                                </select></div>
                                <div className="store-order-meta"><span>{order.fulfillment === 'delivery' ? 'Livraison à domicile' : 'Retrait en boutique'}</span><span>{order.quartier || ''} {order.address || ''}</span></div>
                                <div className="store-order-products">{order.products?.map(product => <div key={product.id || product.name}><span>{product.name} × {product.qty}</span><strong>{((product.discount || product.price) * product.qty).toLocaleString('fr-FR')} {product.currency || order.currency || 'USD'}</strong></div>)}</div>
                                <div className="store-order-footer"><strong>Total {Number(order.total || 0).toLocaleString('fr-FR')} {order.currency || order.products?.[0]?.currency || 'USD'}</strong><div className="store-order-actions"><button className="contact-client-btn" onClick={() => setChatOrder(order)} title="Ouvrir la discussion"><FaCommentDots /> Discussion</button><button className="contact-client-btn" onClick={() => contactClientOnWhatsApp(order)} title="Contacter le client sur WhatsApp"><FaWhatsapp /> WhatsApp</button><button className="delete-order-btn" onClick={e => handleDeleteNotification(e, order.id)} title="Supprimer la commande"><FaTrash /> Supprimer</button></div></div>
                            </article>)}
                        </div>
                    </section>
                )}

                {/* Statistique View */}
                {activeTab === 'statistique' && (
                    <section className="content-section">
                        <div className="section-header">
                            <h2 className="section-title">Statistiques de la boutique</h2>
                        </div>
                        <div className="stats-view">
                            <div className="stat-total-amount">
                                <h3>Montant Total</h3>
                                <p className="total-amount-value">{Object.entries(totalSalesByCurrency).map(([currency, amount]) => `${amount.toLocaleString('fr-FR')} ${currency}`).join(' • ') || '0 USD'}</p>
                            </div>
                            <div className="stat-graph">
                                <h3>Performance</h3>
                                <div className="graph-placeholder">
                                    <p>Graphique des ventes à venir</p>
                                    <div className="bar" style={{height: '60%'}}></div>
                                    <div className="bar" style={{height: '80%'}}></div>
                                    <div className="bar" style={{height: '75%'}}></div>
                                </div>
                            </div>
                            <div className="stat-subscription">
                                <h3>Abonnement</h3>
                                <div className="progress-bar-container large">
                                    <div className="progress-bar" style={{ width: `${subscriptionProgress}%` }}>
                                        <span>{subscriptionProgress.toFixed(0)}%</span>
                                    </div>
                                </div>
                                <p className={`subscription-message ${subscriptionProgress > 25 ? 'high' : 'low'}`}>
                                    {daysLeft > 1 ? `Il vous reste ${daysLeft} jours.` : `Il vous reste ${daysLeft} jour.`}
                                </p>
                            </div>
                        </div>
                    </section>
                )}

                {/* Testimonials View */}
                {activeTab === 'temoignages' && (
                    <section className="content-section">
                        <div className="section-header testimonial-store-heading">
                            <div><span className="eyebrow">Communauté Pleiade</span><h2 className="section-title">Livre d’or des boutiques</h2></div>
                            <span className="testimonial-live-badge">Avis partenaires</span>
                        </div>
                        <div className="testimonial-section">
                            <div className="testimonial-form glass-card">
                                <div className="testimonial-form-icon"><FaCommentDots /></div><div><h3>Partagez votre expérience</h3><p>Votre retour aide les autres boutiques à avancer avec Pleiade.</p></div>
                                <form onSubmit={handleSaveTestimonial} autoComplete="off">
                                    <textarea value={newTestimonial} onChange={(e) => setNewTestimonial(e.target.value)} placeholder="Écrivez votre témoignage..." maxLength="500" required />
                                    <div className="testimonial-form-footer"><small>{newTestimonial.length}/500</small><button type="submit" className="action-btn"><FaCommentDots /> Publier</button></div>
                                </form>
                            </div>
                            <div className="testimonial-list">
                                <h3>Témoignages récents</h3>
                                {testimonials.length === 0 ? <div className="testimonial-empty-store"><FaCommentDots /><p>Les premiers témoignages apparaîtront ici.</p></div> : testimonials.map(t => (
                                    <div key={t.id} className="testimonial-card glass-card">
                                        <span className="testimonial-quote-mark">“</span><p>{t.comment}</p>
                                        <footer><span className="testimonial-author-mark">{(t.shopName || 'B')[0].toUpperCase()}</span><strong>{t.shopName || 'Boutique Pleiade'}</strong><span>•</span>{t.createdAt?.toDate?.().toLocaleDateString('fr-FR') || 'Date récente'}</footer>
                                        {t.adminReply && <div className="testimonial-admin-reply"><strong>Réponse de Pleiade</strong><p>{t.adminReply}</p></div>}
                                        <button className="testimonial-share-btn" onClick={() => shareTestimonial(t)}><FaShareAlt /> Partager</button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>
                )}

            </main>

            <footer className="store-footer">
                <p>&copy; 2026 Ma Boutique. Experience Premium.</p>
            </footer>

            {/* Modal Notifications */}
            {showNotificationModal && (
                <div className="modal-overlay" onClick={() => setShowNotificationModal(false)}>
                    <div className="modal-content notification-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>Notifications</h3>
                            <button className="close-btn" onClick={() => setShowNotificationModal(false)}>×</button>
                        </div>
                        <div className="notification-list">
                            {notifications.length > 0 ? (
                                notifications.map(notif => (
                                    <div key={notif.id} className={`notification-item ${notif.read ? 'read' : 'unread'}`} onClick={() => markAsRead(notif.id)}>
                                        <div className="notif-icon-container">
                                            <FaCommentDots />
                                        </div>
                                        <div className="notif-content">
                                            <div className="notif-header">
                                                <strong>Commande de {notif.clientName}</strong>
                                                <span className="notif-time">
                                                    {notif.createdAt?.toDate().toLocaleDateString('fr-FR')}
                                                </span>
                                            </div>
                                            <p className="notif-details">
                                                <span className="badge-quartier">{notif.quartier}</span>
                                                <span className="badge-phone">{notif.clientPhone}</span>
                                            </p>
                                            <div className="notif-products-list">
                                                {notif.products?.map((p, index) => (
                                                    <div key={index} className="notif-product-item">
                                                        <img src={p.img} alt={p.name} />
                                                        <span>{p.name} (x{p.qty}) - {(p.discount || p.price) * p.qty} {p.currency || notif.currency || 'USD'}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        {!notif.read && <FaCheckDouble className="mark-read-icon" title="Marquer comme vu"/>}
                                    </div>
                                ))
                            ) : (
                                <div className="notification-item">
                                    <p className="notification-message">Aucune nouvelle notification.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {chatOrder && (
                <div className="modal-overlay" onClick={() => setChatOrder(null)}>
                    <div className="modal-content order-chat-modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header"><div><h3>Discussion avec {chatOrder.clientName || 'le client'}</h3><small>Commande de {chatOrder.shopName || user?.name}</small></div><button className="close-btn" onClick={() => setChatOrder(null)}><FaTimes /></button></div>
                        <div className="order-chat-body">{chatMessages.length === 0 ? <p className="notification-message">Aucun message. Proposez un prix ou confirmez la livraison.</p> : chatMessages.map(chatMessage => <div className={`order-chat-message ${chatMessage.sender === `shop:${shopId}` ? 'mine' : 'client'}`} key={chatMessage.id}><p>{chatMessage.text}</p><small>{chatMessage.timestamp?.toDate?.().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) || '...'}</small></div>)}</div>
                        <form className="order-chat-form" onSubmit={sendOrderMessage} autoComplete="off"><input value={chatText} onChange={e => setChatText(e.target.value)} placeholder="Écrire au client..." /><button type="submit" title="Envoyer"><FaCommentDots /></button></form>
                    </div>
                </div>
            )}

            {/* Modal Ajout Catégorie (from original code) */}
            {showCategoryModal && (
                <div className="modal-overlay" onClick={closeCategoryModal}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>{editingCategory ? 'Modifier la' : 'Nouvelle'} Catégorie</h3>
                            <button className="close-btn" onClick={closeCategoryModal}>×</button>
                        </div>
                        <form onSubmit={handleSaveCategory} autoComplete="off">
                            <div className="form-group">
                                <label htmlFor="cat-image-upload" className="file-upload-label">
                                    {categoryImagePreview ? (
                                        <img src={categoryImagePreview} alt="Aperçu" className="image-preview"/>
                                    ) : (
                                        <div className="file-upload-placeholder">
                                            <span>+ Image de la catégorie</span>
                                        </div>
                                    )}
                                </label>
                                <input id="cat-image-upload" type="file" accept="image/*" onChange={handleCategoryImageChange} style={{display: 'none'}} />
                            </div>
                            <div className="form-group">
                                <label>Nom de la catégorie</label>
                                <input type="text" placeholder="Ex: Chaussures" value={newCategory.name || ''} onChange={e => setNewCategory({...newCategory, name: e.target.value})} required />
                            </div>
                            <div className="form-group">
                                <label>Description</label>
                                <textarea placeholder="Description courte..." value={newCategory.description || ''} onChange={e => setNewCategory({...newCategory, description: e.target.value})}></textarea>
                            </div>
                            <button type="submit" className="btn-submit" disabled={isSubmitting}>
                                Enregistrer
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Ajout Produit (from original code) */}
            {showProductModal && (
                <div className="modal-overlay" onClick={closeProductModal}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>{editingProduct ? 'Modifier le' : 'Nouveau'} Produit</h3>
                            <button className="close-btn" onClick={closeProductModal}>×</button>
                        </div>
                        <form onSubmit={handleSaveProduct} autoComplete="off">
                            <div className="form-group">
                                <label htmlFor="prod-image-upload" className="file-upload-label">
                                    {productImagePreview ? (
                                        <img src={productImagePreview} alt="Aperçu" className="image-preview"/>
                                    ) : (
                                        <div className="file-upload-placeholder">
                                            <span>+ Image du produit</span>
                                        </div>
                                    )}
                                </label>
                                <input id="prod-image-upload" type="file" accept="image/*" onChange={handleProductImageChange} style={{display: 'none'}} />
                            </div>
                            <div className="form-group">
                                <label>Nom du produit</label>
                                <input type="text" placeholder="Ex: Nike Air Jordan" value={newProduct.name || ''} onChange={e => setNewProduct({...newProduct, name: e.target.value})} required />
                            </div>
                            <div className="form-group">
                                <label>Description</label>
                                <textarea placeholder="Détails du produit..." value={newProduct.description || ''} onChange={e => setNewProduct({...newProduct, description: e.target.value})}></textarea>
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label>Prix Actuel</label>
                                    <input type="number" placeholder="0.00" value={newProduct.price || ''} onChange={e => setNewProduct({...newProduct, price: parseFloat(e.target.value)})} required />
                                </div>
                                <div className="form-group">
                                    <label>Prix Réduit</label>
                                    <input type="number" placeholder="0.00" value={newProduct.discount || ''} onChange={e => setNewProduct({...newProduct, discount: parseFloat(e.target.value)})} />
                                </div>
                            </div>
                            <div className="form-group">
                                <label>Devise de publication</label>
                                <select value={newProduct.currency || 'USD'} onChange={e => setNewProduct({...newProduct, currency: e.target.value})}>
                                    <option value="USD">Dollar américain (USD)</option>
                                    <option value="CDF">Franc congolais (CDF)</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Catégorie</label>
                                <select value={newProduct.category || ''} onChange={e => setNewProduct({...newProduct, category: e.target.value})}>
                                    <option>Choisir une catégorie...</option>
                                    {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                </select>
                            </div>
                            <button type="submit" className="btn-submit" disabled={isSubmitting}>
                                Enregistrer
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {previewProduct && (
                <div className="product-preview-overlay" onClick={() => setPreviewProduct(null)}>
                    <div className="product-preview-modal" onClick={e => e.stopPropagation()}>
                        <button className="product-preview-close" onClick={() => setPreviewProduct(null)}><FaTimes /></button>
                        <img src={previewProduct.img} alt={previewProduct.name} />
                        <div className="product-preview-copy"><span>{previewProduct.category || 'Produit'}</span><h2>{previewProduct.name}</h2><p>{previewProduct.description || 'Aucune description renseignée.'}</p><strong>{previewProduct.discount || previewProduct.price} {previewProduct.currency || 'USD'}</strong>{previewProduct.img && <a href={previewProduct.img} download={`${previewProduct.name}.jpg`} className="download-product-image"><FaDownload /> Télécharger l’image</a>}</div>
                    </div>
                </div>
            )}

            {/* Modal Paiement Abonnement (Bloquant si expiré) */}
            {showPaymentModal && (
                <div className="modal-overlay blocking-modal">
                    <div className="modal-content payment-modal">
                        <div className="modal-header">
                            <h3 className="text-danger"><FaMoneyBillWave /> Abonnement Expiré</h3>
                        </div>
                        <div className="payment-body">
                            <p>Votre période d'essai ou votre abonnement est terminé. Veuillez renouveler pour accéder à votre boutique.</p>
                            <div className="payment-instructions">
                                <p><strong>1. Envoyez 2$ par Airtel Money au :</strong> <span className="phone-number">0995391926</span></p>
                                <p><strong>2. Remplissez ce formulaire :</strong></p>
                            </div>
                            <form onSubmit={handlePaymentSubmit} className='abonnement' autoComplete="off">
                                <input type="text" placeholder="Nom de la boutique" value={paymentInfo.shopName} readOnly className="input-readonly" />
                                <input type="text" placeholder="Numéro ayant envoyé l'argent" onChange={e => setPaymentInfo({...paymentInfo, phone: e.target.value})} required />
                                <input type="text" placeholder="ID de Transaction = (pleiade)" onChange={e => setPaymentInfo({...paymentInfo, transactionRef: e.target.value})} required />
                                <button type="submit" className="btn-pay">Valider le Paiement</button>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
