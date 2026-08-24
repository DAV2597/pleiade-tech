const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || 'pleiade-tech' });
const auth = getAuth();
const db = getFirestore();

const DEFAULT_ADMINS = [
  ['david@pleiade.tech', 'David!2005', 'david', 'Dev shilla'],
  ['toussaint@pleiade.tech', 'Toussaint!1', 'toussaint', 'Toussaint Anderson'],
  ['ben@pleiade.tech', 'Ben!2222', 'ben', 'Ir Ben'],
  ['obed@pleiade.tech', 'Obed!3333', 'obed', 'Agisha Obed'],
  ['jean@pleiade.tech', 'Jean!4444', 'jean', 'Ir Jean-jacques'],
  ['benite@pleiade.tech', 'Benite!5555', 'benite', 'Benite Shamamba'],
  ['aseri@pleiade.tech', 'Aseri!6666', 'aseri', 'Ir aseri']
];

async function seed() {
  for (const [email, password, login, name] of DEFAULT_ADMINS) {
    let user;
    try {
      user = await auth.getUserByEmail(email);
      user = await auth.updateUser(user.uid, { password, displayName: name });
    } catch (error) {
      if (error.code !== 'auth/user-not-found') throw error;
      user = await auth.createUser({ email, password, displayName: name });
    }

    await auth.setCustomUserClaims(user.uid, { role: 'admin' });
    await db.collection('admins').doc(user.uid).set({
      name: login,
      email,
      role: 'Admin',
      authUid: user.uid,
      createdAt: FieldValue.serverTimestamp()
    }, { merge: true });
    console.log(`Compte admin Firebase prêt: ${email} (${user.uid})`);
  }
}

seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
