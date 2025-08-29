const BaseAgent = require('./baseAgent');
const aiService = require('../services/aiService');

class MessageClassificationAgent extends BaseAgent {
  constructor() {
    super('MessageClassification', { priority: 1 });
    
    this.categories = {
      URGENT: { keywords: ['urgent', 'asap', 'emergency', 'importante', 'urgente'], weight: 10 },
      WORK: { keywords: ['meeting', 'project', 'deadline', 'lavoro', 'progetto', 'riunione'], weight: 8 },
      PERSONAL: { keywords: ['family', 'friend', 'famiglia', 'amico'], weight: 6 },
      PROMOTIONAL: { keywords: ['offer', 'sale', 'discount', 'offerta', 'sconto'], weight: 4 },
      SPAM: { keywords: ['win', 'prize', 'free', 'click', 'link'], weight: 2 },
      FINANCIAL: { keywords: ['payment', 'invoice', 'bank', 'money', 'pagamento', 'fattura'], weight: 9 },
      APPOINTMENT: { keywords: ['appointment', 'schedule', 'calendar', 'appuntamento'], weight: 7 },
      SUPPORT: { keywords: ['help', 'support', 'issue', 'problem', 'aiuto', 'supporto'], weight: 8 }
    };
    
    this.confidenceThreshold = 0.3;
  }

  async execute(message, context) {
    const content = (message.content || '').toLowerCase();
    const subject = (message.subject || '').toLowerCase();
    const fullText = `${subject} ${content}`.trim();
    
    if (!fullText) {
      return { category: 'SCONOSCIUTO', confidence: 0, reason: 'Nessun contenuto da analizzare' };
    }

    // Prova prima con AI reale se disponibile
    if (aiService.isClaudeAvailable()) {
      try {
        this.log(`Utilizzo Claude AI per classificare il messaggio ${message.id}`);
        const aiResult = await aiService.classifyMessageWithClaude(message, context);
        
        this.log(`Claude ha classificato il messaggio ${message.id} come ${aiResult.category} (confidenza: ${aiResult.confidence})`);
        
        return {
          category: aiResult.category,
          confidence: aiResult.confidence,
          reason: aiResult.reason,
          method: 'claude-ai',
          metadata: {
            platform: message.platform,
            wordCount: fullText.split(/\s+/).length,
            hasLinks: /https?:\/\//.test(fullText),
            hasNumbers: /\d+/.test(fullText),
            timeOfDay: new Date(message.timestamp).getHours()
          }
        };
      } catch (error) {
        this.log(`Errore Claude AI, utilizzo il metodo tradizionale: ${error.message}`, 'error');
      }
    }

    // Fallback al metodo originale basato su regole
    this.log(`Utilizzo la classificazione basata su regole per il messaggio ${message.id}`);
    const scores = {};
    let maxScore = 0;
    let bestCategory = 'GENERALE';

    // Calcola punteggi per ogni categoria
    Object.entries(this.categories).forEach(([category, config]) => {
      let score = 0;
      let matchedKeywords = [];

      config.keywords.forEach(keyword => {
        const keywordRegex = new RegExp(`\\b${keyword}\\b`, 'gi');
        const matches = fullText.match(keywordRegex);
        if (matches) {
          score += matches.length * config.weight;
          matchedKeywords.push(keyword);
        }
      });

      scores[category] = {
        score,
        matchedKeywords,
        confidence: Math.min(score / 100, 1) // Normalize to 0-1
      };

      if (score > maxScore) {
        maxScore = score;
        bestCategory = category;
      }
    });

    // Euristiche aggiuntive
    const additionalChecks = this.performAdditionalChecks(message, fullText);
    if (additionalChecks.category && additionalChecks.confidence > scores[bestCategory]?.confidence) {
      bestCategory = additionalChecks.category;
      maxScore = additionalChecks.confidence * 100;
    }

    const confidence = Math.min(maxScore / 100, 1);
    
    // Se la confidenza è troppo bassa, classifica come GENERALE
    if (confidence < this.confidenceThreshold) {
      bestCategory = 'GENERALE';
    }

    const result = {
      category: bestCategory,
      confidence: parseFloat(confidence.toFixed(3)),
      scores,
      matchedKeywords: scores[bestCategory]?.matchedKeywords || [],
      method: 'rules',
      metadata: {
        wordCount: fullText.split(/\s+/).length,
        hasLinks: /https?:\/\//.test(fullText),
        hasNumbers: /\d+/.test(fullText),
        platform: message.platform,
        timeOfDay: new Date(message.timestamp).getHours()
      }
    };

    this.log(`Il messaggio ${message.id} è stato classificato come ${bestCategory} (confidenza: ${confidence})`);
    return result;
  }

  performAdditionalChecks(message, content) {
    const checks = {
      category: null,
      confidence: 0
    };

    // Classificazione basata sull'orario
    const hour = new Date(message.timestamp).getHours();
    if (hour >= 9 && hour <= 17) {
      // Orari lavorativi - più probabile che sia relativo al lavoro
      if (content.includes('meeting') || content.includes('conference')) {
        checks.category = 'WORK';
        checks.confidence = 0.6;
      }
    }

    // Euristiche WhatsApp vs Outlook
    if (message.platform === 'whatsapp') {
      // I messaggi WhatsApp sono spesso più personali
      if (content.length < 50 && !content.includes('http')) {
        checks.category = 'PERSONAL';
        checks.confidence = 0.4;
      }
    } else if (message.platform === 'outlook') {
      // Le email con oggetto sono solitamente più formali
      if (message.subject && message.subject.length > 10) {
        checks.category = 'WORK';
        checks.confidence = 0.5;
      }
    }

    // Rilevamento basato su pattern
    if (/\$\d+|\€\d+|USD|EUR/i.test(content)) {
      checks.category = 'FINANCIAL';
      checks.confidence = 0.8;
    }

    if (/\d{1,2}:\d{2}|\d{1,2}\/\d{1,2}\/\d{4}/.test(content)) {
      checks.category = 'APPOINTMENT';
      checks.confidence = 0.7;
    }

    // Indicatori spam
    const spamPatterns = [
      /click here/i,
      /limited time/i,
      /act now/i,
      /congratulations/i,
      /you've won/i
    ];
    
    if (spamPatterns.some(pattern => pattern.test(content))) {
      checks.category = 'SPAM';
      checks.confidence = 0.9;
    }

    return checks;
  }

  updateCategories(newCategories) {
    this.categories = { ...this.categories, ...newCategories };
    this.log('Le categorie sono state aggiornate');
  }

  addKeywords(category, keywords) {
    if (this.categories[category]) {
      this.categories[category].keywords.push(...keywords);
      this.log(`Aggiunte ${keywords.length} parole chiave alla categoria ${category}`);
    }
  }

  setConfidenceThreshold(threshold) {
    this.confidenceThreshold = Math.max(0, Math.min(1, threshold));
    this.log(`La soglia di confidenza è stata impostata a ${this.confidenceThreshold}`);
  }

  getCategories() {
    return Object.keys(this.categories);
  }

  getCategoryStats() {
    // Questo restituirebbe statistiche sulla cronologia di classificazione
    return this.categories;
  }
}

module.exports = MessageClassificationAgent;