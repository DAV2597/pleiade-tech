const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

initializeApp();
const auth = getAuth();
const db = getFirestore();

const requireAdmin = async (request) => {
  if (!request.auth) {
    throw new HttpsError('permission-denied', 'Réservé aux administrateurs.');
  }

  if (request.auth.token.role === 'admin') {
    return;
  }

  const adminDoc = await db.collection('admins').doc(request.auth.uid).get();
  if (!adminDoc.exists) {
    throw new HttpsError('permission-denied', 'Réservé aux administrateurs.');
  }
};

exports.createManagedAccount = onCall(async (request) => {
  await requireAdmin(request);
  const { email, password, name, role, shopId } = request.data || {};
  const allowedRoles = ['admin', 'boutique', 'client', 'caissier', 'manager', 'partenariat', 'developpeur', 'designer'];

  const strongPassword = typeof password === 'string' && /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{6,}$/.test(password);
  const validEmail = typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const validName = typeof name === 'string' && /^[\p{L}][\p{L} '\u2019-]{1,79}$/u.test(name.trim());
  if (!validEmail || !strongPassword || !validName || !allowedRoles.includes(role)) {
    throw new HttpsError('invalid-argument', 'Email, mot de passe, nom et rôle sont obligatoires.');
  }
  if (role === 'boutique' && !shopId) {
    throw new HttpsError('invalid-argument', 'Une boutique doit être associée à son compte.');
  }

  try {
    const user = await auth.createUser({ email, password, displayName: name });
    const claims = { role, ...(shopId ? { shopId } : {}) };
    await auth.setCustomUserClaims(user.uid, claims);
    await db.collection('users').doc(user.uid).set({ uid: user.uid, email, name, role, ...(shopId ? { shopId } : {}), createdAt: FieldValue.serverTimestamp() }, { merge: true });
    return { uid: user.uid };
  } catch (error) {
    if (error.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'Cet email est déjà utilisé.');
    throw new HttpsError('internal', 'La création du compte a échoué.');
  }
});

exports.getUserStats = onCall(async (request) => {
  await requireAdmin(request);
  let pageToken;
  let total = 0;
  do {
    const page = await auth.listUsers(1000, pageToken);
    total += page.users.length;
    pageToken = page.pageToken;
  } while (pageToken);
  return { total };
});


exports.assignUserRole = onCall(async (request) => {
  await requireAdmin(request);
  const { uid, role, shopId } = request.data || {};
  if (!uid || !role) throw new HttpsError('invalid-argument', 'UID et rôle sont obligatoires.');
  await auth.setCustomUserClaims(uid, { role, ...(shopId ? { shopId } : {}) });
  await db.collection('users').doc(uid).set({ role, ...(shopId ? { shopId } : {}) }, { merge: true });
  return { success: true };
});

exports.weeklyReport = onSchedule({ schedule: 'every saturday 18:00', timeZone: 'Africa/Kinshasa' }, async () => {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const snapshot = await db.collection('orders').where('createdAt', '>=', since).get();
  const totals = snapshot.docs.reduce((result, orderDoc) => {
    const order = orderDoc.data();
    result.orders += 1;
    result.revenue += Number(order.total || 0);
    return result;
  }, { orders: 0, revenue: 0 });
  await db.collection('reports').add({ type: 'weekly', periodStart: since, generatedAt: FieldValue.serverTimestamp(), ...totals });
});
