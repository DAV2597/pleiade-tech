const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

const serviceAccountPath = path.join(
  __dirname,
  '..',
  'pleiade-tech-firebase-adminsdk-fbsvc-79d64b27b3.json'
);

if (!fs.existsSync(serviceAccountPath)) {
  console.error('Service account absent :', serviceAccountPath);
  console.error('Place ton fichier JSON Firebase Admin SDK à la racine du projet.');
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(serviceAccountPath),
});

const db = admin.firestore();
const firestore = admin.firestore;

const DEFAULT_ADMINS = [
  { email: 'david@pleiade.tech', password: 'shilla2005', name: 'Dev shilla', login: 'david' },
  { email: 'toussaint@pleiade.tech', password: 'Toussaint!1', name: 'Toussaint Anderson', login: 'toussaint' },
  { email: 'ben@pleiade.tech', password: 'Ben!2222', name: 'Ir Ben', login: 'ben' },
  { email: 'obed@pleiade.tech', password: 'Obed!3333', name: 'Agisha Obed', login: 'obed' },
  { email: 'jean@pleiade.tech', password: 'Jean!4444', name: 'Ir Jean-jacques', login: 'jean' },
  { email: 'benite@pleiade.tech', password: 'Benite!5555', name: 'Benite Shamamba', login: 'benite' },
  { email: 'aseri@pleiade.tech', password: 'Aseri!6666', name: 'Ir aseri', login: 'aseri' },
];

const BOUTIQUES = [
  {
    shopId: 'boutique-demo-01',
    name: 'Boutique Demo',
    email: 'boutique.demo@pleiade.tech',
    password: 'Boutique!123',
    phone: '+243812345678',
    address: 'Bukavu, RDC',
    active: true,
  },
];

const CLIENTS = [
  {
    uid: 'client-demo-01',
    email: 'client.demo@pleiade.tech',
    password: 'Client!123',
    name: 'Client Demo',
    phone: '+243900000001',
  },
];

async function ensureAuthUser({ email, password, name, claims = {} }) {
  try {
    const user = await admin.auth().getUserByEmail(email);
    await admin.auth().updateUser(user.uid, {
      displayName: name,
      email,
      password,
    });
    await admin.auth().setCustomUserClaims(user.uid, claims);
    console.log(`✅ Utilisateur existant mis à jour : ${email} (${user.uid})`);
    return user;
  } catch (err) {
    if (err.code !== 'auth/user-not-found') throw err;

    const user = await admin.auth().createUser({
      email,
      password,
      displayName: name,
      emailVerified: true,
    });

    await admin.auth().setCustomUserClaims(user.uid, claims);
    console.log(`✅ Utilisateur créé : ${email} (${user.uid})`);
    return user;
  }
}

async function ensureFirestoreDoc(collectionName, docId, data) {
  const ref = db.collection(collectionName).doc(docId);
  await ref.set(
    {
      ...data,
      updatedAt: firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  console.log(`✅ Firestore ok: ${collectionName}/${docId}`);
}

async function createDefaultAdmins() {
  for (const adminAccount of DEFAULT_ADMINS) {
    const user = await ensureAuthUser({
      email: adminAccount.email,
      password: adminAccount.password,
      name: adminAccount.name,
      claims: { role: 'admin' },
    });

    await ensureFirestoreDoc('admins', user.uid, {
      uid: user.uid,
      email: adminAccount.email,
      name: adminAccount.login,
      displayName: adminAccount.name,
      role: 'admin',
      authUid: user.uid,
      createdAt: firestore.FieldValue.serverTimestamp(),
    });
  }
}

async function createBoutiqueAccounts() {
  for (const boutique of BOUTIQUES) {
    const user = await ensureAuthUser({
      email: boutique.email,
      password: boutique.password,
      name: boutique.name,
      claims: {
        role: 'boutique',
        shopId: boutique.shopId,
      },
    });

    await ensureFirestoreDoc('boutiques', boutique.shopId, {
      id: boutique.shopId,
      uid: user.uid,
      authUid: user.uid,
      name: boutique.name,
      email: boutique.email,
      phone: boutique.phone,
      address: boutique.address,
      role: 'boutique',
      active: boutique.active,
      createdAt: firestore.FieldValue.serverTimestamp(),
    });

    await ensureFirestoreDoc('accounts', user.uid, {
      uid: user.uid,
      authUid: user.uid,
      email: boutique.email,
      name: boutique.name,
      role: 'boutique',
      shopId: boutique.shopId,
      createdAt: firestore.FieldValue.serverTimestamp(),
    });
  }
}

async function createClientAccounts() {
  for (const client of CLIENTS) {
    const user = await ensureAuthUser({
      email: client.email,
      password: client.password,
      name: client.name,
      claims: {
        role: 'client',
      },
    });

    await ensureFirestoreDoc('users', user.uid, {
      uid: user.uid,
      authUid: user.uid,
      name: client.name,
      email: client.email,
      phone: client.phone,
      role: 'client',
      accountType: 'client',
      createdAt: firestore.FieldValue.serverTimestamp(),
    });

    await ensureFirestoreDoc('accounts', user.uid, {
      uid: user.uid,
      authUid: user.uid,
      email: client.email,
      name: client.name,
      role: 'client',
      accountType: 'client',
      createdAt: firestore.FieldValue.serverTimestamp(),
    });
  }
}

async function main() {
  console.log('Début du script de configuration Firebase...');

  await createDefaultAdmins();
  await createBoutiqueAccounts();
  await createClientAccounts();

  console.log('✅ Script terminé avec succès.');
  console.log('---');
  console.log('À tester maintenant :');
  console.log('1. Admin : david@pleiade.tech / shilla2005');
  console.log('2. Boutique : boutique.demo@pleiade.tech / Boutique!123');
  console.log('3. Client : client.demo@pleiade.tech / Client!123');
}

main().catch((error) => {
  console.error('Erreur pendant la configuration Firebase :');
  console.error(error);
  process.exit(1);
});
