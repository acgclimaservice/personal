const BaseAgent = require('./baseAgent');
const aiService = require('../services/aiService');

class ReplySuggestionAgent extends BaseAgent {
  constructor() {
    super('ReplySuggestion', { priority: 5 });
    
    // Configurable number of suggestions
    this.maxSuggestions = 3;
    
    // Template-based fallback suggestions
    this.templates = {
      greeting: ['Ciao! Come stai?', 'Buongiorno! Tutto bene?', 'Salve! Come va?'],
      thanks: ['Grazie mille!', 'Ti ringrazio!', 'Molto gentile, grazie!'],
      confirmation: ['Perfetto!', 'Va bene!', 'D\'accordo!'],
      question: ['Potresti dirmi di più?', 'Puoi spiegarmi meglio?', 'Ho qualche domanda...']
    };
  }

  async execute(message, context) {
    try {
      // Generate AI-powered suggestions first
      if (aiService.isGeminiAvailable()) {
        return await this.generateAISuggestions(message, context);
      }
      
      // Fallback to template-based suggestions
      return this.generateTemplateSuggestions(message, context);
      
    } catch (error) {
      this.log(`Errore nella generazione suggerimenti per il messaggio ${message.id}: ${error.message}`, 'error');
      return this.generateTemplateSuggestions(message, context);
    }
  }

  async generateAISuggestions(message, context) {
    this.log(`Utilizzo Gemini AI per generare suggerimenti di risposta per il messaggio ${message.id}`);
    
    const classification = context.results?.MessageClassification?.category || 'GENERALE';
    const sentiment = context.results?.SentimentAnalysis?.sentiment || 'NEUTRAL';
    
    const prompt = `Genera 3 suggerimenti di risposta in italiano per questo messaggio WhatsApp:

Messaggio ricevuto: "${message.content || ''}"
Mittente: ${message.fromName || 'Cliente'}  
Categoria: ${classification}
Sentiment: ${sentiment}
Ora: ${new Date().toLocaleTimeString('it-IT')}

Regole per i suggerimenti:
1. Risposte brevi e naturali (massimo 2 frasi)
2. Tono amichevole ma professionale
3. In italiano
4. Adatti al contesto WhatsApp
5. Tre opzioni diverse: formale, informale, neutro

Rispondi SOLO con questo formato JSON:
{
  "suggestions": [
    {
      "type": "formale",
      "text": "Risposta formale qui"
    },
    {
      "type": "informale", 
      "text": "Risposta informale qui"
    },
    {
      "type": "neutro",
      "text": "Risposta neutra qui"
    }
  ]
}`;

    try {
      const result = await aiService.generateReplySuggestionsWithGemini(message, context, prompt);
      
      if (result && result.suggestions && result.suggestions.length > 0) {
        this.log(`Gemini ha generato ${result.suggestions.length} suggerimenti per il messaggio ${message.id}`);
        
        return {
          suggestions: result.suggestions.slice(0, this.maxSuggestions),
          method: 'ai',
          confidence: 0.85,
          metadata: {
            classification,
            sentiment,
            messageLength: message.content?.length || 0,
            timeOfDay: new Date().getHours()
          }
        };
      }
      
      throw new Error('Nessun suggerimento generato da Gemini');
      
    } catch (error) {
      this.log(`Errore Gemini per suggerimenti: ${error.message}`, 'error');
      throw error;
    }
  }

  generateTemplateSuggestions(message, context) {
    this.log(`Utilizzo suggerimenti basati su template per il messaggio ${message.id}`);
    
    const content = (message.content || '').toLowerCase();
    const classification = context.results?.MessageClassification?.category;
    const sentiment = context.results?.SentimentAnalysis?.sentiment;
    
    let suggestions = [];
    
    // Based on message content patterns
    if (content.includes('ciao') || content.includes('salve') || content.includes('buongiorno')) {
      suggestions = this.templates.greeting;
    } else if (content.includes('grazie') || content.includes('thank')) {
      suggestions = this.templates.thanks;
    } else if (content.includes('?')) {
      suggestions = this.templates.question;
    } else if (classification === 'URGENTE') {
      suggestions = [
        'Ho ricevuto il tuo messaggio, ti risponderò al più presto.',
        'Messaggio urgente ricevuto, sto verificando.',
        'Ti ricontatterò entro breve per risolvere la questione.'
      ];
    } else if (classification === 'APPUNTAMENTO') {
      suggestions = [
        'Confermo la disponibilità, ti farò sapere.',
        'Verifico il calendario e ti rispondo subito.',
        'Per l\'appuntamento va bene, organizziamo i dettagli.'
      ];
    } else if (sentiment === 'POSITIVE') {
      suggestions = [
        'Che bello! Grazie per avermi scritto.',
        'Fantastico! Ti rispondo subito.',
        'Perfetto! Sono contento di sentirti.'
      ];
    } else if (sentiment === 'NEGATIVE') {
      suggestions = [
        'Mi dispiace per l\'inconveniente, vediamo come risolvere.',
        'Capisco la tua preoccupazione, ti aiuto subito.',
        'Scusa per il problema, cerchiamo una soluzione.'
      ];
    } else {
      // Default neutral suggestions
      suggestions = [
        'Grazie per il messaggio, ti rispondo a breve.',
        'Ho ricevuto, ti ricontatto presto.',
        'Messaggio ricevuto, grazie!'
      ];
    }
    
    // Format as structured response
    const formattedSuggestions = suggestions.slice(0, this.maxSuggestions).map((text, index) => ({
      type: ['neutro', 'formale', 'informale'][index] || 'neutro',
      text: text
    }));
    
    this.log(`Generati ${formattedSuggestions.length} suggerimenti basati su template per il messaggio ${message.id}`);
    
    return {
      suggestions: formattedSuggestions,
      method: 'template',
      confidence: 0.6,
      metadata: {
        classification,
        sentiment,
        pattern: 'template-based'
      }
    };
  }

  // Configuration methods
  setMaxSuggestions(count) {
    this.maxSuggestions = Math.max(1, Math.min(5, count));
    this.log(`Numero massimo di suggerimenti impostato a ${this.maxSuggestions}`);
  }

  addTemplate(category, suggestions) {
    this.templates[category] = suggestions;
    this.log(`Aggiunto template per categoria: ${category}`);
  }

  getTemplates() {
    return this.templates;
  }

  // Stats
  getSuggestionStats() {
    return {
      maxSuggestions: this.maxSuggestions,
      availableTemplates: Object.keys(this.templates).length,
      stats: this.getStats()
    };
  }
}

module.exports = ReplySuggestionAgent;