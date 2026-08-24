import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from "../../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where, addDoc, serverTimestamp, doc, runTransaction, orderBy } from "firebase/firestore";
import { ShoppingCart, ArrowLeft, Store, MapPin, CheckCircle, X, LogOut, Plus, Minus, Search, UserCircle, Sparkles, Download, MessageCircle } from "lucide-react";
import { FaStar, FaRegStar, FaStarHalfAlt } from 'react-icons/fa';
import '../styles/client.css';

export default function Client() {
    const navigate = useNavigate();
    const [view, setView] = useState('shops'); // shops, categories, products, cart
    const [shops, setShops] = useState([]);
    const [selectedShop, setSelectedShop] = useState(null);
    const [categories, setCategories] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState(null);
    const [products, setProducts] = useState([]);
    const [cart, setCart] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('pleiade_cart') || '[]');
        } catch {
            return [];
        }
    });
    const [showCheckoutModal, setShowCheckoutModal] = useState(false);
    const [productQuantities, setProductQuantities] = useState({});
    const [clientInfo, setClientInfo] = useState({ name: '', phone: '', quartier: '', address: '', fulfillment: 'pickup' });
    const [searchTerm, setSearchTerm] = useState('');
    const [checkoutNotice, setCheckoutNotice] = useState('');
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [showProfile, setShowProfile] = useState(false);
    const [currentUser, setCurrentUser] = useState(auth.currentUser);
    const [clientOrders, setClientOrders] = useState([]);
    const [chatOrder, setChatOrder] = useState(null);
    const [chatMessages, setChatMessages] = useState([]);
    const [chatText, setChatText] = useState('');
    const [unreadMessages, setUnreadMessages] = useState(0);

    useEffect(() => onAuthStateChanged(auth, setCurrentUser), []);

    useEffect(() => {
        if (!currentUser) {
            setClientOrders([]);
            return undefined;
        }
        const unsubscribe = onSnapshot(query(collection(db, 'orders'), where('clientUid', '==', currentUser.uid)), snapshot => {
            setClientOrders(snapshot.docs.map(orderDoc => ({ id: orderDoc.id, ...orderDoc.data() })));
        });
        return () => unsubscribe();
    }, [currentUser]);

    const getOrderConversationId = (order) => `shop_${order.shopId}_client_${(currentUser?.uid || order.clientPhone || order.clientName || order.id).replace(/\W/g, '')}`;

    useEffect(() => {
        if (!chatOrder || !currentUser) return undefined;
        const messagesRef = collection(db, 'orderConversations', getOrderConversationId(chatOrder), 'messages');
        const unsubscribe = onSnapshot(query(messagesRef, orderBy('timestamp', 'asc')), snapshot => {
            const messages = snapshot.docs.map(messageDoc => ({ id: messageDoc.id, ...messageDoc.data() }));
            setChatMessages(messages);
            const unread = messages.filter(message => message.sender !== `client:${currentUser.uid}` && !message.readByClient).length;
            setUnreadMessages(unread);
            if (unread && document.visibilityState === 'hidden' && window.Notification?.permission === 'granted') {
                new Notification('Nouveau message boutique', { body: 'Votre boutique vous a répondu au sujet de votre commande.' });
            }
        });
        return () => unsubscribe();
    }, [chatOrder, currentUser]);

    const sendClientMessage = async (event) => {
        event.preventDefault();
        if (!chatText.trim() || !chatOrder || !currentUser) return;
        await addDoc(collection(db, 'orderConversations', getOrderConversationId(chatOrder), 'messages'), { text: chatText.trim(), sender: `client:${currentUser.uid}`, timestamp: serverTimestamp(), orderId: chatOrder.id, readByClient: true });
        setChatText('');
    };

    const getShopCartKey = (shopId) => `pleiade_cart_${shopId}`;

    useEffect(() => {
        if (selectedShop) {
            localStorage.setItem(getShopCartKey(selectedShop.id), JSON.stringify(cart));
        }
        localStorage.setItem('pleiade_cart', JSON.stringify(cart));
    }, [cart, selectedShop]);

    const openCheckout = () => {
        if (selectedShop && cart.some(product => product.shopId !== selectedShop.id)) {
            setCart([]);
            setCheckoutNotice('Le panier précédent appartenait à une autre boutique. Il a été vidé.');
            window.setTimeout(() => setCheckoutNotice(''), 5000);
            return;
        }
        if (!auth.currentUser) {
            setCheckoutNotice('Connectez-vous ou créez un compte avant de valider votre commande.');
            window.setTimeout(() => setCheckoutNotice(''), 5000);
            navigate('/login');
            return;
        }
        setShowCheckoutModal(true);
    };

    // Charger les boutiques actives
    useEffect(() => {
        const q = query(collection(db, "boutiques"), where("active", "==", true));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const shopsData = snapshot.docs.map(doc => {
                const data = doc.data();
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
                    expiration.setDate(expiration.getDate() + 30);
                }

                const totalDuration = expiration - subscriptionStart;
                const remainingDuration = Math.max(0, expiration - now);
                const progress = totalDuration > 0 ? (remainingDuration / totalDuration) * 100 : 0;
                return { id: doc.id, ...data, progress: Math.max(0, Math.min(100, progress)) };
            });
            setShops(shopsData);
        });
        return () => unsubscribe();
    }, []);

    // Charger les catégories quand une boutique est sélectionnée
    useEffect(() => {
        if (selectedShop) {
            const q = query(collection(db, "categories"), where("shopId", "==", selectedShop.id));
            const unsubscribe = onSnapshot(q, (snapshot) => {
                setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            });
            return () => unsubscribe();
        }
    }, [selectedShop]);

    // Charger les produits quand une catégorie est sélectionnée
    useEffect(() => {
        if (selectedShop && selectedCategory) {
            const q = query(
                collection(db, "products"), 
                where("shopId", "==", selectedShop.id),
                where("category", "==", selectedCategory.name)
            );
            const unsubscribe = onSnapshot(q, (snapshot) => {
                setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            });
            return () => unsubscribe();
        }
    }, [selectedShop, selectedCategory]);

    const updateCartQuantity = (product, newQty) => {
        setCart(currentCart => {
            if (newQty <= 0) {
                return currentCart.filter(p => p.id !== product.id);
            }
            return currentCart.map(p => (p.id === product.id ? { ...p, qty: newQty } : p));
        });
    };

    const addToCart = (product) => {
        const productCurrency = product.currency || 'USD';
        if (cart.length > 0 && (cart[0].currency || 'USD') !== productCurrency) {
            setCheckoutNotice('Le panier ne peut contenir qu’une seule devise. Videz-le avant de changer de devise.');
            window.setTimeout(() => setCheckoutNotice(''), 5000);
            return;
        }
        const existing = cart.find(p => p.id === product.id);
        const qtyToAdd = productQuantities[product.id] || 1;
        if (existing) {
            updateCartQuantity(product, existing.qty + qtyToAdd);
        } else {
            setCart([...cart, { ...product, currency: productCurrency, qty: qtyToAdd }]);
        }
    };

    const handleCheckout = async (e) => {
        e.preventDefault();
        if (!selectedShop || cart.length === 0) return;
        if (cart.some(product => product.shopId !== selectedShop.id)) {
            setCart([]);
            setCheckoutNotice('Commande annulée : le panier contenait un produit d’une autre boutique.');
            window.setTimeout(() => setCheckoutNotice(''), 5000);
            return;
        }

        const orderData = {
            shopId: selectedShop.id,
            shopName: selectedShop.name,
            clientUid: auth.currentUser?.uid || null,
            clientEmail: auth.currentUser?.email || null,
            clientName: clientInfo.name,
            clientPhone: clientInfo.phone,
            quartier: clientInfo.quartier,
            address: clientInfo.address,
            fulfillment: clientInfo.fulfillment,
            products: cart,
            total: cart.reduce((sum, p) => sum + (p.discount || p.price) * p.qty, 0),
            currency: cart[0]?.currency || 'USD',
            createdAt: serverTimestamp(),
            read: false,
            status: 'pending'
        };

        await addDoc(collection(db, "orders"), orderData);

        const shopPhone = (selectedShop.phone || '').replace(/\D/g, '');
        const items = cart.map(item => `${item.name} x${item.qty}`).join(', ');
        const whatsappMessage = `Bonjour ${selectedShop.name}, je viens de passer une commande : ${items}. Total : ${orderData.total.toLocaleString('fr-FR')} ${orderData.currency}. Client : ${clientInfo.name}, téléphone : ${clientInfo.phone}. Mode : ${clientInfo.fulfillment === 'delivery' ? 'livraison à domicile' : 'retrait en boutique'}. Adresse : ${clientInfo.address}, ${clientInfo.quartier}.`;
        if (shopPhone) window.open(`https://wa.me/${shopPhone}?text=${encodeURIComponent(whatsappMessage)}`, '_blank', 'noopener,noreferrer');
        setCheckoutNotice(shopPhone ? "Commande enregistrée. Le message WhatsApp est prêt à être envoyé." : "Commande enregistrée. Le boutiquier vous contactera bientôt.");
        window.setTimeout(() => setCheckoutNotice(''), 5000);
        
        setCart([]);
        localStorage.removeItem(getShopCartKey(selectedShop.id));
        localStorage.removeItem('pleiade_cart');
        setShowCheckoutModal(false);
        setView('shops');
        setSelectedShop(null);
    };

    const handleBack = () => {
        setSearchTerm('');
        if (view === 'products') setView('categories');
        else if (view === 'categories') {
            if (selectedShop) localStorage.setItem(getShopCartKey(selectedShop.id), JSON.stringify(cart));
            setView('shops');
            setSelectedShop(null);
            setCart([]);
        }
    };

    // --- Rating Helpers ---
    const calculateAverageRating = (ratings) => {
        if (!ratings || ratings.length === 0) return 0;
        const sum = ratings.reduce((a, b) => a + b, 0);
        return sum / ratings.length;
    };

    const StarRatingDisplay = ({ rating, size = 16 }) => {
        const stars = [];
        for (let i = 1; i <= 5; i++) {
            if (i <= rating) {
                stars.push(<FaStar key={i} color="#ffc107" size={size} />);
            } else if (i === Math.ceil(rating) && !Number.isInteger(rating)) {
                stars.push(<FaStarHalfAlt key={i} color="#ffc107" size={size} />);
            } else {
                stars.push(<FaRegStar key={i} color="#e4e5e9" size={size} />);
            }
        }
        return <div className="star-rating-display">{stars}</div>;
    };

    const handleRateProduct = async (productId, rating) => {
        // NOTE: This is a simplified implementation. A real app would need to 
        // prevent multiple votes from the same user, likely requiring client authentication.
        // For now, we'll allow anonymous updates.
        const productRef = doc(db, "products", productId);
        try {
            await runTransaction(db, async (transaction) => {
                const productDoc = await transaction.get(productRef);
                if (!productDoc.exists()) {
                    throw "Document does not exist!";
                }
                const ratings = productDoc.data().ratings || [];
                // Here you might want to check if user already rated
                // For example, using localStorage or a user ID if available
                ratings.push(rating);
                transaction.update(productRef, { ratings: ratings });
            });
            alert("Merci pour votre évaluation !");
        } catch (error) {
            console.error("Failed to rate product: ", error);
            alert("Une erreur est survenue lors de l'évaluation.");
        }
    };

    // Filtrage
    const filteredShops = shops.filter(s => 
        s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        (s.address && s.address.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    const filteredProducts = products.filter(p => 
        p.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="client-wrapper">
            {checkoutNotice && <div className="client-toast" role="status"><CheckCircle size={18} />{checkoutNotice}</div>}
            <header className="client-header">
                <div className="header-left">
                    {view !== 'shops' && (
                        <button onClick={handleBack} className="back-button">
                            <ArrowLeft size={24} />
                        </button>
                    )}
                    <button className="client-brand" onClick={() => { if (selectedShop) localStorage.setItem(getShopCartKey(selectedShop.id), JSON.stringify(cart)); setCart([]); setView('shops'); setSelectedShop(null); setSelectedCategory(null); setSearchTerm(''); }} aria-label="Retour à l’accueil shopping">PLEIADE<span>SHOP</span></button>
                </div>
                
                <div className="search-container desk">
                    <Search className="search-icon" size={18} />
                    <input 
                        type="text" 
                        placeholder={view === 'shops' ? "Rechercher une boutique..." : "Rechercher un produit..."}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <div className="header-right">
                    {currentUser && <button className="client-profile" onClick={() => setShowProfile(true)} title={currentUser.displayName || 'Mon profil'}><span className="client-profile-image">{currentUser.photoURL ? <img src={currentUser.photoURL} alt="Profil" /> : <UserCircle size={19}/>}</span><span className="client-profile-name">{currentUser.displayName || currentUser.email?.split('@')[0] || 'Mon compte'}</span></button>}
                    {currentUser && clientOrders.length > 0 && <button className="client-message-button" onClick={() => setChatOrder(clientOrders[clientOrders.length - 1])} title="Messages boutique"><MessageCircle size={18}/>{unreadMessages > 0 && <span>{unreadMessages}</span>}</button>}
                    {cart.length > 0 && (
                        <button onClick={openCheckout} className="cart-button">
                            <ShoppingCart size={20} />
                            <span>Panier ({cart.reduce((sum, p) => sum + p.qty, 0)})</span>
                            <span className="cart-total-preview">{cart.reduce((sum, p) => sum + (p.discount || p.price) * p.qty, 0)} {cart[0]?.currency || 'USD'}</span>
                        </button>
                    )}
                    <button onClick={async () => { if (currentUser) { await auth.signOut(); } else { navigate('/login'); } }} className="auth-button" title={currentUser ? 'Se déconnecter' : 'Se connecter'}>
                        {currentUser ? <LogOut size={18} /> : <UserCircle size={18} />}
                        <span>{currentUser ? 'Sign out' : 'Sign in'}</span>
                    </button>
                </div>
            </header>

            <main className="client-content">
            {/* VUE BOUTIQUES */}
            {view === 'shops' && (
                <>
                    <section className="client-hero">
                        <div className="hero-overlay"></div>
                        <div className="hero-content">
                            <span className="hero-eyebrow"><Sparkles size={15}/> LA PLACE DE MARCHÉ PLEIADE</span>
                            <h2>Trouvez ce qui vous ressemble.</h2>
                            <p>Des boutiques locales, des produits choisis et une expérience d’achat simple, rapide et élégante.</p>
                            <button className="hero-shop-button" onClick={() => document.querySelector('.store-grid')?.scrollIntoView({ behavior: 'smooth' })}>Explorer les boutiques <ArrowLeft size={16}/></button>
                        </div>
                    </section>

                    <div className="section-header-client">
                        <div><span className="section-eyebrow">Sélection Pleiade</span><h2>Nos boutiques partenaires</h2></div>
                        <span className="section-count">{filteredShops.length} boutique{filteredShops.length > 1 ? 's' : ''}</span>
                    </div>

                     <div className="search-container mobile">
                        <Search className="search-icon" size={18} />
                        <input 
                            type="text" 
                            placeholder={view === 'shops' ? "Rechercher une boutique..." : "Rechercher un produit..."}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div><br />
                    {filteredShops.length === 0 ? (
                        <div className="empty-state">Aucune boutique ne correspond à votre recherche.</div>
                    ) : (
                        <div className="store-grid">
                            {filteredShops.map(shop => (
                                <div key={shop.id} onClick={() => { if (selectedShop && selectedShop.id !== shop.id) { localStorage.setItem(getShopCartKey(selectedShop.id), JSON.stringify(cart)); } const savedCart = JSON.parse(localStorage.getItem(getShopCartKey(shop.id)) || '[]'); setCart(savedCart); setSelectedShop(shop); setView('categories'); setSearchTerm(''); }} className="store-card-client">
                                    <div className="store-card-header">
                                        <div className="store-avatar" style={{backgroundImage: `url(${shop.img})`}}>{!shop.img && shop.name[0].toUpperCase()}</div>
                                        <div className="store-rating"><FaStar size={14} fill="#d4af37" color="#d4af37"/> 4.8</div>
                                    </div>
                                    <div className="store-info">
                                        <h3>{shop.name}</h3>
                                        <p><MapPin size={14} /> {shop.address || 'Bukavu'}</p>
                                        {shop.phone && <p className="shop-whatsapp"><span>WhatsApp</span> {shop.phone}</p>}
                                    </div>
                                    <div className="store-progression" title="Niveau de confiance">
                                        <div className="progress-bar" style={{ width: `${shop.progress}%` }}></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}
            
            {/* VUE CATEGORIES */}
            {view === 'categories' && (
                <div>
                    <div className="section-header-client">
                        <h2>Rayons de {selectedShop?.name}</h2>
                    </div>
                    <div className="category-grid-client">
                        {categories.map(cat => (
                            <div key={cat.id} onClick={() => { setSelectedCategory(cat); setView('products'); }} className="category-card-client">
                                {cat.img ? (
                                    <img src={cat.img} alt={cat.name} />
                                ) : (
                                    <div className="category-placeholder">
                                        <Store color="#ccc" size={40} />
                                    </div>
                                )}
                                <div className="category-name-client">
                                    {cat.name}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            
            {/* VUE PRODUITS */}
            {view === 'products' && (
                <div>
                    <div className="section-header-client">
                        <h2>{selectedCategory?.name}</h2>
                    </div>
                    {filteredProducts.length === 0 ? (
                        <div className="empty-state">Aucun produit trouvé.</div>
                    ) : (
                    <div className="product-grid-client">
                        {filteredProducts.map(prod => {
                            const cartItem = cart.find(p => p.id === prod.id);
                            const quantity = productQuantities[prod.id] || 1;
                            return (
                                <div key={prod.id} className="product-card-client" onClick={() => setSelectedProduct(prod)}>
                                <div className="product-image-client">
                                    {prod.img && <img src={prod.img} alt={prod.name} />}
                                </div>
                                <div className="product-info-client">
                                    <h3>{prod.name}</h3>
                                    <p>{prod.description}</p>
                                    <div className="product-rating-client">
                                        <StarRatingDisplay rating={calculateAverageRating(prod.ratings)} />
                                        <span>({prod.ratings?.length || 0} avis)</span>
                                    </div>
                                                    <div className="product-price-client">
                                            {prod.discount ? (
                                                <>
                                                    <span className="old-price">{prod.price} {prod.currency || 'USD'}</span>
                                                    <span className="new-price">{prod.discount} {prod.currency || 'USD'}</span>
                                                </>
                                            ) : (
                                                <span className="new-price">{prod.price} {prod.currency || 'USD'}</span>
                                            )}
                                        </div>
                                    <div className="product-actions-client">
                                        <div className="quantity-selector">
                                            <button onClick={() => setProductQuantities({...productQuantities, [prod.id]: Math.max(1, quantity - 1)})}><Minus size={16} /></button>
                                            <input 
                                                type="number" 
                                                value={quantity} 
                                                onChange={(e) => setProductQuantities({...productQuantities, [prod.id]: Math.max(1, parseInt(e.target.value) || 1)})}
                                            />
                                            <button onClick={() => setProductQuantities({...productQuantities, [prod.id]: quantity + 1})}><Plus size={16} /></button>
                                        </div>
                                        <button onClick={(event) => { event.stopPropagation(); addToCart(prod); }} className="add-to-cart-btn">
                                            <ShoppingCart size={16} /> Ajouter
                                        </button>
                                    </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                    )}
                </div>
            )}
            </main>

            {selectedProduct && <div className="product-detail-overlay" onClick={() => setSelectedProduct(null)}><div className="product-detail-modal" onClick={event => event.stopPropagation()}><button className="product-detail-close" onClick={() => setSelectedProduct(null)}><X size={20}/></button><img src={selectedProduct.img} alt={selectedProduct.name}/><div><span className="product-detail-category">{selectedProduct.category}</span><h2>{selectedProduct.name}</h2><p>{selectedProduct.description || 'Produit proposé par cette boutique partenaire.'}</p><strong>{selectedProduct.discount || selectedProduct.price} {selectedProduct.currency || 'USD'}</strong><div className="product-detail-actions"><button className="add-to-cart-btn" onClick={() => { addToCart(selectedProduct); setSelectedProduct(null); }}>Ajouter au panier</button>{selectedProduct.img && <a className="image-download-btn" href={selectedProduct.img} download={`${selectedProduct.name}.jpg`}><Download size={16}/> Télécharger l’image</a>}</div></div></div></div>}

            {showProfile && currentUser && <div className="profile-overlay" onClick={() => setShowProfile(false)}><div className="profile-modal" onClick={event => event.stopPropagation()}><button className="product-detail-close" onClick={() => setShowProfile(false)}><X size={20}/></button><div className="profile-avatar-large">{currentUser.photoURL ? <img src={currentUser.photoURL} alt={currentUser.displayName || 'Profil'}/> : <UserCircle size={54}/>}</div><h2>{currentUser.displayName || 'Mon compte'}</h2><p>{currentUser.email}</p>{currentUser.photoURL && <a className="image-download-btn" href={currentUser.photoURL} download="profil-pleiade.jpg"><Download size={16}/> Télécharger la photo</a>}<button className="auth-button" onClick={() => { auth.signOut(); setShowProfile(false); }}>Sign out</button></div></div>}

            {chatOrder && <div className="chat-overlay" onClick={() => setChatOrder(null)}><div className="chat-modal" onClick={event => event.stopPropagation()}><div className="chat-modal-header"><div><strong>{chatOrder.shopName || 'Boutique'}</strong><small>Discussion au sujet de votre commande</small></div><button onClick={() => setChatOrder(null)}><X size={18}/></button></div><div className="chat-order-picker">{clientOrders.map(order => <button key={order.id} className={order.id === chatOrder.id ? 'active' : ''} onClick={() => setChatOrder(order)}>Commande {order.id.slice(0, 6)} · {order.total} {order.currency || 'USD'}</button>)}</div><div className="chat-messages">{chatMessages.length === 0 ? <p>Aucun message. Échangez avec la boutique sur votre commande.</p> : chatMessages.map(message => <div key={message.id} className={`chat-bubble ${message.sender === `client:${currentUser.uid}` ? 'mine' : ''}`}><p>{message.text}</p><small>{message.timestamp?.toDate?.().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) || '...'}</small></div>)}</div><form className="chat-compose" onSubmit={sendClientMessage}><input value={chatText} onChange={event => setChatText(event.target.value)} placeholder="Écrire à la boutique..." /><button type="submit"><MessageCircle size={17}/></button></form></div></div>}

            {/* MODAL CHECKOUT */}
            {showCheckoutModal && (
                <div className="modal-overlay">
                    <div className="modal-content checkout-modal">
                        <div className="modal-header">
                            <h2>Validation de la commande</h2>
                            <button onClick={() => setShowCheckoutModal(false)} className="close-btn"><X /></button>
                        </div>
                        
                        <div className="cart-items-list">
                            {cart.map(item => (
                                <div key={item.id} className="cart-item">
                                    <img src={item.img} alt={item.name} className="cart-item-image" />
                                    <div className="cart-item-info">
                                        <h4>{item.name}</h4>
                                        <p>{(item.discount || item.price)} {item.currency || 'USD'}</p>
                                    </div>
                                    <div className="cart-item-controls">
                                        <div className="quantity-control small">
                                            <button onClick={() => updateCartQuantity(item, item.qty - 1)}><Minus size={14} /></button>
                                            <span>{item.qty}</span>
                                            <button onClick={() => updateCartQuantity(item, item.qty + 1)}><Plus size={14} /></button>
                                        </div>
                                        <span className="cart-item-total">{(item.discount || item.price) * item.qty} {item.currency || 'USD'}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="cart-footer">
                            <div className="cart-total">
                                <span>Total</span>
                                Total: {cart.reduce((sum, p) => sum + (p.discount || p.price) * p.qty, 0)} {cart[0]?.currency || 'USD'}
                            </div>
                        </div>

                        <form onSubmit={handleCheckout} autoComplete="off">
                            <div className="form-group fulfillment-choice">
                                <label>Mode de réception</label>
                                <div className="fulfillment-options">
                                    <label><input type="radio" name="fulfillment" value="pickup" checked={clientInfo.fulfillment === 'pickup'} onChange={e => setClientInfo({...clientInfo, fulfillment: e.target.value})} /> Retrait en boutique</label>
                                    <label><input type="radio" name="fulfillment" value="delivery" checked={clientInfo.fulfillment === 'delivery'} onChange={e => setClientInfo({...clientInfo, fulfillment: e.target.value})} /> Livraison à domicile</label>
                                </div>
                            </div>
                            <div className="form-group">
                                <label>Votre Nom</label>
                                <input type="text" required 
                                       onChange={e => setClientInfo({...clientInfo, name: e.target.value})} />
                            </div>
                            <div className="form-group">
                                <label>Numéro de Téléphone</label>
                                <input type="tel" required placeholder="Ex: 099..." 
                                       onChange={e => setClientInfo({...clientInfo, phone: e.target.value})} />
                            </div>
                            <div className="form-group">
                                <label>Quartier (Bukavu)</label>
                                <select required onChange={e => setClientInfo({...clientInfo, quartier: e.target.value})}>
                                    <option value="">Choisir...</option>
                                    <option value="Nyawera">Nyawera</option>
                                    <option value="Nguba">Nguba</option>
                                    <option value="Panzi">Panzi</option>
                                    <option value="Kadutu">Kadutu</option>
                                    <option value="Bagira">Bagira</option>
                                    <option value="Ibanda">Ibanda</option>
                                    <option value="Muhumba">Muhumba</option>
                                    <option value="Labotte">Labotte</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Adresse précise (Avenue, N°)</label>
                                <textarea required placeholder="Ex: Av. du Lac, N° 12, Réf. Hôpital..."
                                          onChange={e => setClientInfo({...clientInfo, address: e.target.value})}></textarea>
                            </div>
                            <button type="submit" className="btn-submit">
                                <CheckCircle size={20} /> Confirmer la commande
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
