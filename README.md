# Initialisation des comptes Firebase

Les comptes admin par défaut ne sont plus authentifiés depuis `localStorage`. Ils doivent être créés dans Firebase Auth avec le rôle `admin` et leurs documents Firestore associés.

Depuis la racine du projet, configure d'abord `GOOGLE_APPLICATION_CREDENTIALS` avec une clé de compte de service Firebase, puis exécute :

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\chemin\service-account.json"
$env:FIREBASE_PROJECT_ID="pleiade-tech"
npm run seed:admins
```

Les mots de passe initiaux sont définis dans `functions/seedDefaultAdmins.js`. Après le seed, les admins peuvent créer les comptes boutiquier depuis l'espace admin ; ces comptes reçoivent automatiquement les claims Firebase `role: boutique` et `shopId`.
# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
