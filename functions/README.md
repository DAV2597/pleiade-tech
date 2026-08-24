# Pleiade Firebase Functions

## Installation

Depuis la racine du projet :

```bash
cd functions
npm install
cd ..
firebase login
firebase use pleiade-tech
```

## Déploiement

Firebase Cloud Functions nécessite le plan Blaze :

```bash
firebase deploy --only functions
```

## Premier administrateur

Les fonctions `createManagedAccount` et `assignUserRole` exigent le claim Firebase `role=admin`.

Le premier admin doit donc être initialisé une seule fois depuis un environnement de confiance avec Firebase Admin SDK. Ne place jamais une clé de service dans `src/` ou dans le navigateur.

Après cette initialisation, l’admin peut utiliser `createManagedAccount` pour créer les comptes agents et boutiques. La fonction attribue :

- `role=admin` pour un agent administrateur ;
- `role=boutique` et `shopId=<id>` pour une boutique ;
- les rôles opérationnels définis dans `functions/index.js`.

## Rapport du samedi

`weeklyReport` est planifié chaque samedi à 18:00 dans le fuseau `Africa/Kinshasa`. Il écrit un document dans `reports` avec le total de commandes et le chiffre d’affaires des sept derniers jours.

## Règles Firestore

Publie `firestore.rules` uniquement après l’initialisation du premier claim admin et la migration des comptes legacy. Les anciennes connexions basées uniquement sur `localStorage` ne peuvent pas être autorisées par des règles Firestore sécurisées.
