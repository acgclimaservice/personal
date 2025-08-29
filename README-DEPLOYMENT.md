# Firebase Deployment Guide

Questo progetto è configurato per essere pubblicato su Firebase Hosting.

## Setup iniziale

1. **Installare Firebase CLI** (se non già installato):
   ```bash
   npm install -g firebase-tools
   ```

2. **Login a Firebase**:
   ```bash
   firebase login
   ```

3. **Verificare il progetto Firebase**:
   ```bash
   firebase projects:list
   ```
   Dovrebbe mostrare `personal-2685e` come progetto disponibile.

## Deploy

### Su Windows:
```bash
deploy.bat
```

### Su Linux/Mac:
```bash
chmod +x deploy.sh
./deploy.sh
```

### Manuale:
```bash
firebase deploy --only hosting
```

## Configurazione

- **Project ID**: `personal-2685e`
- **Hosting directory**: `frontend/`
- **URL pubblico**: https://personal-2685e.web.app/

## File di configurazione

- `firebase.json` - Configurazione principale Firebase
- `.firebaserc` - Project ID e configurazioni ambiente
- `deploy.sh` / `deploy.bat` - Script di deploy automatizzato

## Note importanti

- Il backend Node.js NON è incluso nel deploy Firebase Hosting (solo frontend statico)
- Per il backend, considera Firebase Functions oppure un hosting separato come Heroku/Vercel
- Le API keys e configurazioni sensibili dovrebbero essere gestite tramite Firebase Config

## Struttura deployment

```
firebase deploy
├── frontend/
│   ├── index.html (→ servito come root)
│   ├── script.js
│   ├── style.css
│   └── assets/
└── backend/ (non deployato - solo locale)
```