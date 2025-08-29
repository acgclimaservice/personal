# 🤖 Configurazione AI Services

Per utilizzare le funzionalità AI del sistema (classificazione messaggi, analisi sentiment, estrazione task), è necessario configurare le API keys.

## 📋 Servizi AI Supportati

### 1. **Anthropic Claude** (Raccomandato)
- **Utilizzo**: Classificazione messaggi e analisi sentiment
- **Modello**: claude-3-haiku-20240307
- **Costo**: Molto basso per questi task

### 2. **Google Gemini**
- **Utilizzo**: Estrazione task e risposte automatiche
- **Modello**: gemini-1.5-flash  
- **Costo**: Gratuito fino a 15 richieste/minuto

## 🔑 Come Ottenere le API Keys

### Claude API Key
1. Vai su [console.anthropic.com](https://console.anthropic.com/)
2. Crea un account o accedi
3. Vai su "API Keys" nel menu
4. Clicca "Create Key"
5. Copia la chiave e aggiungila al file `.env`

### Gemini API Key
1. Vai su [aistudio.google.com](https://aistudio.google.com/app/apikey)
2. Accedi con il tuo account Google
3. Clicca "Create API Key"
4. Seleziona un progetto Google Cloud (o creane uno nuovo)
5. Copia la chiave e aggiungila al file `.env`

## ⚙️ Configurazione

1. **Copia il file di esempio**:
   ```bash
   cp .env.example .env
   ```

2. **Modifica il file `.env`**:
   ```bash
   # Sostituisci con le tue API keys reali
   ANTHROPIC_API_KEY=sk-ant-api03-...
   GEMINI_API_KEY=AIza...
   ```

3. **Riavvia il server**:
   ```bash
   npm run dev
   ```

4. **Verifica lo stato** nel box "🤖 AI Services" nell'interfaccia

## 💰 Costi Stimati

### Claude (Pay-per-use)
- **Input**: ~$0.25 per 1M token
- **Output**: ~$1.25 per 1M token
- **Costo mensile stimato**: ~$1-5 per uso normale

### Gemini (Gratuito)
- **Limite**: 15 richieste/minuto, 1500/giorno
- **Costo**: Gratuito per la maggior parte degli usi

## 🔍 Troubleshooting

### Servizi AI "Disconnessi"
1. Verifica che le API keys siano corrette nel file `.env`
2. Riavvia il server dopo aver modificato `.env`
3. Controlla i log del server per errori specifici

### Errori di Quota
- **Claude**: Aggiungi credito al tuo account
- **Gemini**: Attendi il reset dei limiti (ogni minuto/giorno)

### Performance Lenta
- Le API AI aggiungono 1-3 secondi per messaggio
- Puoi disabilitare singoli agent dal dashboard se necessario

## 🛡️ Sicurezza

- **NON** committare il file `.env` nel repository
- Le API keys sono sensibili - trattale come password
- Usa limiti di spesa sui provider AI per evitare sorprese