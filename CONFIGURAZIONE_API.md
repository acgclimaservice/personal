# Configurazione API Keys per Connessioni Reali

## WhatsApp Business API

Per utilizzare WhatsApp Business API hai bisogno di:

1. **Account WhatsApp Business API**
   - Registrati su https://developers.facebook.com/
   - Crea una app Business e attiva WhatsApp Business API
   - Ottieni il numero di telefono verificato

2. **Variabili richieste:**
   ```bash
   WHATSAPP_BUSINESS_TOKEN=your_permanent_token_here
   WHATSAPP_PHONE_ID=your_phone_number_id_here
   WHATSAPP_BUSINESS_PHONE_ID=your_business_phone_number_id_here
   ```

3. **Configurazione Firebase Functions:**
   ```bash
   firebase functions:config:set whatsapp.token="YOUR_TOKEN"
   firebase functions:config:set whatsapp.phone_id="YOUR_PHONE_ID"
   firebase functions:config:set whatsapp.business_phone_id="YOUR_BUSINESS_PHONE_ID"
   ```

## Gmail API

Per utilizzare Gmail API:

1. **Google Cloud Console**
   - Vai su https://console.cloud.google.com/
   - Crea un progetto o usa quello esistente
   - Attiva Gmail API
   - Crea credenziali OAuth 2.0

2. **Variabili richieste:**
   ```bash
   GMAIL_CLIENT_ID=your_oauth_client_id
   GMAIL_CLIENT_SECRET=your_oauth_client_secret
   ```

3. **Configurazione Firebase Functions:**
   ```bash
   firebase functions:config:set gmail.client_id="YOUR_CLIENT_ID"
   firebase functions:config:set gmail.client_secret="YOUR_CLIENT_SECRET"
   ```

## Teams API (Microsoft Graph)

Per utilizzare Microsoft Teams:

1. **Azure AD App Registration**
   - Vai su https://portal.azure.com/
   - Registra una nuova app in Azure AD
   - Configura i permessi per Microsoft Graph

2. **Variabili richieste:**
   ```bash
   TEAMS_CLIENT_ID=your_azure_app_client_id
   TEAMS_CLIENT_SECRET=your_azure_app_client_secret
   TEAMS_TENANT_ID=your_azure_tenant_id
   ```

## Trello API

Per utilizzare Trello:

1. **Trello Developer**
   - Vai su https://trello.com/app-key
   - Ottieni API Key e Token

2. **Variabili richieste:**
   ```bash
   TRELLO_API_KEY=your_trello_api_key
   TRELLO_TOKEN=your_trello_token
   ```

## Deploy delle configurazioni

Dopo aver configurato tutte le variabili:

```bash
# Deploy delle functions aggiornate
firebase deploy --only functions

# Verifica configurazione
firebase functions:config:get
```

## Test delle connessioni

Una volta deployato, puoi testare le connessioni:

1. **WhatsApp**: Endpoint `/whatsapp/qr` e `/whatsapp/connect`
2. **Gmail**: Endpoint `/gmail/auth` per OAuth flow  
3. **Teams**: Endpoint `/teams/connect`
4. **Trello**: Endpoint `/trello/connect`

## Webhook Configuration

Per ricevere messaggi in tempo reale:

### WhatsApp Business API
- Configure webhook URL: `https://us-central1-personal-2685e.cloudfunctions.net/api/whatsapp/webhook`
- Verify token: `your_verify_token`

### Gmail API
- Usa Gmail Push Notifications con Pub/Sub
- Configure topic: `projects/personal-2685e/topics/gmail-notifications`

## Sicurezza

⚠️ **IMPORTANTE**: Non condividere mai le API keys in repository pubblici!

- Usa sempre `firebase functions:config:set` per produzione
- Per sviluppo locale, crea `.env` in `/functions/` (ignorato da git)
- Rigenera i token se compromessi