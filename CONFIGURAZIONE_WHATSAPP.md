# 📱 CONFIGURAZIONE WHATSAPP BUSINESS API

## 🔧 STEP-BY-STEP GUIDE

### 1. Facebook Developer Console
1. Vai su: https://developers.facebook.com/
2. Crea account developer (se non ce l'hai)
3. Crea nuova app → Tipo: **Business**

### 2. Attiva WhatsApp Business API  
1. Dashboard app → "Aggiungi prodotto"
2. Seleziona: **WhatsApp Business API**
3. Click "Get Started"

### 3. Ottieni Credenziali
Nella sezione API Setup troverai:

**Phone Number ID:**
```
Esempio: 123456789012345
```

**Temporary Access Token:**  
```
Esempio: EAAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### 4. Configura Firebase Functions

```bash
# Naviga alla directory progetto
cd C:\APP\PERSONAL\unified-inbox

# Configura Phone ID principale
firebase functions:config:set whatsapp.phone_id="TUO_PHONE_NUMBER_ID"

# Configura Phone ID business (numero 0383 640606)  
firebase functions:config:set whatsapp.business_phone_id="TUO_BUSINESS_PHONE_NUMBER_ID"

# Configura Access Token (TEMPORANEO per ora)
firebase functions:config:set whatsapp.token="TUO_TEMPORARY_ACCESS_TOKEN"

# Deploy configurazione
firebase deploy --only functions
```

### 5. Test Connessione

Dopo il deploy, testa:

1. **Vai su:** https://personal-2685e.web.app
2. **Clicca:** "Connetti" sotto WhatsApp
3. **Risultato:** Dovrebbe mostrare "Connesso" e numero di telefono

### 6. Token Permanente (IMPORTANTE!)

Il token temporaneo scade in 24 ore. Per uno permanente:

1. **Facebook Developer Console** → Tua app
2. **WhatsApp** → **Configuration**  
3. **Create System User** → Genera token permanente
4. **Aggiorna config:**
   ```bash
   firebase functions:config:set whatsapp.token="NUOVO_TOKEN_PERMANENTE"
   firebase deploy --only functions
   ```

### 7. Webhook Setup (Opzionale)

Per ricevere messaggi in tempo reale:

1. **Webhook URL:** `https://us-central1-personal-2685e.cloudfunctions.net/api/whatsapp/webhook`
2. **Verify Token:** `unified_inbox_webhook_2025`

### 8. Invio Messaggi Test

Una volta configurato:

1. **Nuovo Messaggio** → WhatsApp
2. **Destinatario:** Numero di telefono (formato internazionale)
3. **Messaggio:** Testo di prova
4. **Invia:** Dovrebbe inviare messaggio reale!

---

## 🎯 RISULTATO FINALE

✅ **WhatsApp connesso** con API ufficiale Facebook  
✅ **Invio messaggi reali** tramite interfaccia web  
✅ **Ricezione messaggi** (se webhook configurato)  
✅ **Integrazione completa** con agenti AI

## ⚠️ NOTE IMPORTANTI

- **Numero verificato:** Serve numero WhatsApp Business verificato
- **Limiti API:** 1000 messaggi/mese gratis, poi a pagamento
- **Compliance:** Rispetta policy WhatsApp Business
- **Backup:** Salva token in luogo sicuro

## 🆘 TROUBLESHOOTING

**Errore "Phone number not verified":**
- Verifica numero in Facebook Business Manager

**Errore "Access token expired":**
- Genera nuovo token permanente

**Messaggi non inviati:**
- Controlla template message policy WhatsApp