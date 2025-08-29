const Anthropic = require('@anthropic-ai/sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

class AIService {
  constructor() {
    this.claude = null;
    this.gemini = null;
    this.initializeServices();
  }

  initializeServices() {
    // Initialize Claude
    if (process.env.ANTHROPIC_API_KEY) {
      this.claude = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
      });
      console.log('Claude AI inizializzato');
    } else {
      console.log('ANTHROPIC_API_KEY non trovata - Claude disabilitato');
    }

    // Initialize Gemini
    if (process.env.GEMINI_API_KEY) {
      this.gemini = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      console.log('Gemini AI inizializzato');
    } else {
      console.log('GEMINI_API_KEY non trovata - Gemini disabilitato');
    }
  }

  async classifyMessageWithClaude(message, context = null) {
    if (!this.claude) {
      throw new Error('Claude non disponibile');
    }

    // Build conversation context for better classification
    let conversationContext = '';
    if (context && context.conversationHistory && context.conversationHistory.length > 0) {
      conversationContext = '\n\nContesto conversazione precedente:';
      context.conversationHistory.slice(-3).forEach((msg, index) => {
        const msgTime = new Date(msg.timestamp).toLocaleTimeString('it-IT');
        const sender = msg.from_name || (msg.from_me ? 'Io' : 'Contatto');
        conversationContext += `\n${index + 1}. [${msgTime}] ${sender}: ${(msg.content || '').substring(0, 100)}...`;
      });
      conversationContext += '\n\nUtilizza questo contesto per una classificazione più accurata.\n';
    }

    const prompt = `Analizza questo messaggio e classificalo in una delle seguenti categorie:
URGENTE, LAVORO, PERSONALE, PROMOZIONALE, SPAM, FINANZIARIO, APPUNTAMENTO, SUPPORTO, GENERALE

Messaggio attuale: "${message.content || ''}"
Oggetto: "${message.subject || ''}"
Piattaforma: ${message.platform}
Mittente: ${message.fromName || 'Sconosciuto'}${conversationContext}

Rispondi SOLO con questo formato JSON:
{
  "category": "CATEGORIA",
  "confidence": 0.85,
  "reason": "Breve spiegazione"
}`;

    try {
      const response = await this.claude.messages.create({
        model: "claude-3-haiku-20240307",
        max_tokens: 200,
        messages: [{
          role: "user",
          content: prompt
        }]
      });

      return JSON.parse(response.content[0].text);
    } catch (error) {
      console.error('Errore Claude classificazione:', error);
      throw error;
    }
  }

  async analyzeSentimentWithClaude(message, context = null) {
    if (!this.claude) {
      throw new Error('Claude non disponibile');
    }

    // Build conversation context for better sentiment analysis
    let conversationContext = '';
    if (context && context.conversationHistory && context.conversationHistory.length > 0) {
      conversationContext = '\n\nContesto conversazione precedente:';
      context.conversationHistory.slice(-2).forEach((msg, index) => {
        const sender = msg.from_name || (msg.from_me ? 'Io' : 'Contatto');
        conversationContext += `\n${sender}: ${(msg.content || '').substring(0, 150)}`;
      });
      conversationContext += '\n\nTieni conto del contesto per analizzare il sentiment.\n';
    }

    const prompt = `Analizza il sentiment di questo messaggio:

Messaggio attuale: "${message.content || ''}"
Oggetto: "${message.subject || ''}"${conversationContext}

Rispondi SOLO con questo formato JSON:
{
  "sentiment": "POSITIVE|NEGATIVE|NEUTRAL",
  "confidence": 0.85,
  "scores": {
    "positive": 0.1,
    "negative": 0.8,
    "neutral": 0.1
  },
  "reason": "Breve spiegazione"
}`;

    try {
      const response = await this.claude.messages.create({
        model: "claude-3-haiku-20240307",
        max_tokens: 200,
        messages: [{
          role: "user",
          content: prompt
        }]
      });

      return JSON.parse(response.content[0].text);
    } catch (error) {
      console.error('Errore Claude sentiment:', error);
      throw error;
    }
  }

  async extractTasksWithGemini(message) {
    if (!this.gemini) {
      throw new Error('Gemini non disponibile');
    }

    const model = this.gemini.getGenerativeModel({ model: "gemini-1.5-flash" });

    const prompt = `Estrai eventuali compiti o azioni da questo messaggio:

Messaggio: "${message.content || ''}"
Oggetto: "${message.subject || ''}"

Cerca: appuntamenti, chiamate, compiti, promemoria, scadenze.

Rispondi SOLO con questo formato JSON:
{
  "tasks": [
    {
      "type": "appuntamento|chiamata|compito|promemoria",
      "description": "Descrizione del compito",
      "priority": "alta|media|bassa",
      "deadline": "data se presente o null"
    }
  ]
}

Se non ci sono compiti, rispondi: {"tasks": []}`;

    try {
      const result = await model.generateContent(prompt);
      const response = await result.response;
      return JSON.parse(response.text());
    } catch (error) {
      console.error('Errore Gemini task extraction:', error);
      throw error;
    }
  }

  async generateAutoReplyWithGemini(message, context) {
    if (!this.gemini) {
      throw new Error('Gemini non disponibile');
    }

    const model = this.gemini.getGenerativeModel({ model: "gemini-1.5-flash" });

    const classification = context.results?.MessageClassification?.category || 'GENERALE';
    const sentiment = context.results?.SentimentAnalysis?.sentiment || 'NEUTRAL';

    const prompt = `Genera una risposta automatica professionale per questo messaggio:

Messaggio originale: "${message.content || ''}"
Mittente: ${message.fromName || 'Cliente'}
Categoria: ${classification}
Sentiment: ${sentiment}
Piattaforma: ${message.platform}

Regole:
- Risposta breve e professionale
- In italiano
- Riconosci il messaggio ricevuto
- Non impegnarti con promesse specifiche
- Indica che risponderai presto

Rispondi SOLO con questo formato JSON:
{
  "subject": "Oggetto della risposta",
  "body": "Corpo della risposta",
  "shouldSend": true/false
}`;

    try {
      const result = await model.generateContent(prompt);
      const response = await result.response;
      return JSON.parse(response.text());
    } catch (error) {
      console.error('Errore Gemini auto-reply:', error);
      throw error;
    }
  }

  isClaudeAvailable() {
    return !!this.claude;
  }

  async generateReplySuggestionsWithGemini(message, context, customPrompt = null) {
    if (!this.gemini) {
      throw new Error('Gemini non disponibile');
    }

    const model = this.gemini.getGenerativeModel({ model: "gemini-1.5-flash" });
    
    // Build conversation context for better reply suggestions
    let conversationContext = '';
    if (context && context.conversationHistory && context.conversationHistory.length > 0) {
      conversationContext = '\n\nContesto conversazione:';
      context.conversationHistory.slice(-3).forEach((msg, index) => {
        const sender = msg.from_name || (msg.from_me ? 'Io' : 'Cliente');
        conversationContext += `\n${sender}: ${msg.content || ''}`;
      });
      conversationContext += '\n\nGenera risposte che tengano conto di questo contesto.\n';
    }
    
    const prompt = customPrompt || `Genera 3 suggerimenti di risposta in italiano per questo messaggio WhatsApp:

Messaggio attuale: "${message.content || ''}"
Mittente: ${message.fromName || 'Cliente'}${conversationContext}

Rispondi SOLO con formato JSON:
{
  "suggestions": [
    {"type": "formale", "text": "risposta formale"},
    {"type": "informale", "text": "risposta informale"}, 
    {"type": "neutro", "text": "risposta neutra"}
  ]
}`;

    try {
      const result = await model.generateContent(prompt);
      const response = await result.response;
      let text = response.text();
      
      // Clean up markdown formatting if present
      text = text.replace(/```json\n?|\n?```/g, '').trim();
      
      return JSON.parse(text);
    } catch (error) {
      console.error('Errore Gemini reply suggestions:', error);
      throw error;
    }
  }

  isClaudeAvailable() {
    return !!this.claude;
  }

  isGeminiAvailable() {
    return !!this.gemini;
  }
}

module.exports = new AIService();