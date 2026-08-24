import { initializeApp, getApps } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, setPersistence, browserLocalPersistence, inMemoryPersistence } from "firebase/auth";

const firebaseConfig = {
  // REMPLACE PAR TES COORDONNÉES RÉCUPÉRÉES DANS LA CONSOLE FIREBASE
  apiKey: "AIzaSyBognB2vdvk_HAogVXeMhO4S60ayIPfHlg",
  authDomain: "pleiade-tech.firebaseapp.com",
  projectId: "pleiade-tech",
  storageBucket: "pleiade-tech.firebasestorage.app",
  messagingSenderId: "529028946755",
  appId: "1:529028946755:web:efd0bf4bc36fff00b9edf6",
  measurementId: "G-39H7WWDBJN"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error("Impossible d'activer la persistance de session Firebase", error);
});

const secondaryApp = getApps().find((candidate) => candidate.name === "accountCreator") || initializeApp(firebaseConfig, "accountCreator");
export const accountCreatorAuth = getAuth(secondaryApp);
setPersistence(accountCreatorAuth, inMemoryPersistence).catch((error) => {
  console.error("Impossible de configurer la session secondaire Firebase", error);
});