# 📧 Configurazione Gmail

## 🔑 Setup Google Cloud Console

### 1. Crea un progetto Google Cloud
1. Vai su [Google Cloud Console](https://console.cloud.google.com/)
2. Crea un nuovo progetto o seleziona uno esistente
3. Abilita la **Gmail API**:
   - Vai in "API e servizi" → "Libreria"
   - Cerca "Gmail API" e abilitala

### 2. Configura OAuth 2.0
1. Vai in "API e servizi" → "Credenziali"
2. Clicca "Crea credenziali" → "ID client OAuth 2.0"
3. Seleziona "Applicazione web"
4. Aggiungi URI di reindirizzamento:
   ```
   http://localhost:3000/auth/google/callback
   ```
5. Salva e copia:
   - **Client ID**
   - **Client Secret**

### 3. Configura il file .env
Aggiungi al file `.env`:
```bash
# Gmail Configuration
GMAIL_CLIENT_ID=your_client_id_here.apps.googleusercontent.com
GMAIL_CLIENT_SECRET=your_client_secret_here
GMAIL_REDIRECT_URI=http://localhost:3000/auth/google/callback
```

### 4. Scopes necessari
Il sistema richiede questi permessi Gmail:
- `https://www.googleapis.com/auth/gmail.readonly` - Leggere email
- `https://www.googleapis.com/auth/gmail.send` - Inviare email
- `https://www.googleapis.com/auth/gmail.modify` - Modificare email

## 🚀 Prima configurazione

1. Avvia il server: `npm run dev`
2. Vai su http://localhost:3000
3. Clicca "Connetti Gmail" nella sidebar
4. Autorizza l'app nel popup Google
5. Verifica che lo status diventi "Connesso"

## ⚠️ Troubleshooting

### Errore "redirect_uri_mismatch"
- Verifica che l'URI nel Google Cloud Console sia esatto
- Controlla che non ci siano spazi o caratteri extra

### Errore "invalid_client"
- Verifica Client ID e Secret nel file .env
- Riavvia il server dopo aver modificato .env

### Token scaduto
- Il sistema gestisce automaticamente il refresh token
- Se persistono errori, ri-autorizza dall'interfaccia

## 🔒 Sicurezza

- Le credenziali sono salvate localmente
- Il refresh token permette accesso continuativo
- Revoca accesso da: [myaccount.google.com/permissions](https://myaccount.google.com/permissions)