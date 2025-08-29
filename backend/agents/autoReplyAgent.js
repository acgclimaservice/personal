const BaseAgent = require('./baseAgent');
const aiService = require('../services/aiService');

class AutoReplyAgent extends BaseAgent {
  constructor() {
    super('AutoReply', { priority: 4 });
    
    this.autoReplyEnabled = false; // Disabled by default for safety
    this.aiReplyEnabled = false; // AI replies disabled by default for safety
    this.rules = new Map();
    this.templates = new Map();
    this.rateLimits = new Map(); // To prevent spam
    this.maxRepliesPerHour = 5;
    this.cooldownPeriod = 3600000; // 1 hour in ms
    
    this.initializeDefaultRules();
    this.initializeTemplates();
  }

  initializeDefaultRules() {
    // Safe default rules - mostly acknowledgments
    this.addRule('out-of-office', {
      condition: (message, context) => {
        const hour = new Date().getHours();
        const isWeekend = new Date().getDay() === 0 || new Date().getDay() === 6;
        return (hour < 9 || hour > 17) || isWeekend;
      },
      template: 'out-of-office',
      platforms: ['outlook'],
      enabled: false
    });

    this.addRule('urgent-acknowledgment', {
      condition: (message, context) => {
        const classification = context.results?.MessageClassification;
        return classification?.category === 'URGENT' && classification.confidence > 0.7;
      },
      template: 'urgent-ack',
      platforms: ['whatsapp', 'outlook'],
      enabled: false
    });

    this.addRule('support-ticket', {
      condition: (message, context) => {
        const classification = context.results?.MessageClassification;
        return classification?.category === 'SUPPORT' && classification.confidence > 0.6;
      },
      template: 'support-ticket',
      platforms: ['outlook'],
      enabled: false
    });

    this.addRule('appointment-request', {
      condition: (message, context) => {
        const classification = context.results?.MessageClassification;
        const taskExtraction = context.results?.TaskExtraction;
        return classification?.category === 'APPOINTMENT' || 
               taskExtraction?.tasks?.some(task => task.type === 'meeting');
      },
      template: 'appointment-ack',
      platforms: ['outlook'],
      enabled: false
    });
  }

  initializeTemplates() {
    this.addTemplate('out-of-office', {
      subject: 'Auto-Reply: Out of Office',
      body: `Grazie per il tuo messaggio. Attualmente sono fuori ufficio e risponderò appena possibile.
      
Per urgenze, puoi contattare [contatto alternativo].

Cordiali saluti`,
      variables: ['contactInfo', 'returnDate']
    });

    this.addTemplate('urgent-ack', {
      subject: 'Re: {originalSubject}',
      body: `Ho ricevuto il tuo messaggio urgente e ti risponderò nel più breve tempo possibile.

Grazie per la pazienza.`,
      variables: ['originalSubject']
    });

    this.addTemplate('support-ticket', {
      subject: 'Ticket di Supporto Creato - #{ticketId}',
      body: `Grazie per aver contattato il supporto. 

Il tuo ticket #{ticketId} è stato creato e sarà processato entro 24 ore.

Dettagli del ticket:
- ID: #{ticketId}
- Categoria: Supporto Tecnico
- Priorità: Normale

Ti aggiorneremo non appena avremo novità.`,
      variables: ['ticketId']
    });

    this.addTemplate('appointment-ack', {
      subject: 'Re: Richiesta Appuntamento',
      body: `Ho ricevuto la tua richiesta di appuntamento.

Verificherò la mia agenda e ti confermerò la disponibilità entro 24 ore.

Grazie.`,
      variables: []
    });
  }

  async execute(message, context) {
    if (!this.autoReplyEnabled) {
      return { skipped: true, reason: 'Auto-risposta disabilitata globalmente' };
    }

    // Check rate limits
    const senderId = message.from || message.sender;
    if (!this.checkRateLimit(senderId)) {
      return { 
        skipped: true, 
        reason: 'Limite rate superato per mittente',
        rateLimitInfo: this.getRateLimitInfo(senderId)
      };
    }

    // Don't auto-reply to sent messages
    if (message.type === 'sent') {
      return { skipped: true, reason: 'Impossibile rispondere a messaggi inviati' };
    }

    // Prova prima con AI se abilitato
    if (this.aiReplyEnabled && aiService.isGeminiAvailable()) {
      try {
        this.log(`Utilizzo Gemini AI per la risposta automatica al messaggio ${message.id}`);
        const aiReply = await aiService.generateAutoReplyWithGemini(message, context);
        
        if (aiReply && aiReply.shouldSend && aiReply.body) {
          const sent = await this.sendReply(message, aiReply, context);
          
          if (sent) {
            this.updateRateLimit(senderId);
            this.log(`Gemini AI ha generato e inviato una risposta per il messaggio ${message.id}`);
            
            return {
              sent: true,
              method: 'gemini-ai',
              recipient: senderId,
              platform: message.platform,
              replyContent: aiReply,
              generated: true
            };
          }
        } else {
          this.log(`Gemini AI ha deciso di non rispondere al messaggio ${message.id}`);
        }
      } catch (error) {
        this.log(`Errore nella risposta automatica con Gemini AI: ${error.message}`, 'error');
      }
    }

    // Fallback alle regole tradizionali
    for (const [ruleName, rule] of this.rules) {
      if (!rule.enabled) continue;
      
      if (!rule.platforms.includes(message.platform)) continue;

      try {
        if (await rule.condition(message, context)) {
          const reply = await this.generateReply(rule.template, message, context);
          
          if (reply) {
            const sent = await this.sendReply(message, reply, context);
            
            if (sent) {
              this.updateRateLimit(senderId);
              
              return {
                sent: true,
                rule: ruleName,
                template: rule.template,
                recipient: senderId,
                platform: message.platform,
                replyContent: reply,
                method: 'rules'
              };
            }
          }
        }
      } catch (error) {
        this.log(`Errore nell'applicazione della regola ${ruleName}: ${error.message}`, 'error');
      }
    }

    return { sent: false, reason: 'Nessuna regola applicabile trovata' };
  }

  async generateReply(templateName, message, context) {
    const template = this.templates.get(templateName);
    if (!template) {
      this.log(`Template ${templateName} non trovato`, 'error');
      return null;
    }

    const variables = {
      originalSubject: message.subject || 'Messaggio',
      senderName: message.fromName || message.sender_name || 'Cliente',
      ticketId: this.generateTicketId(),
      timestamp: new Date().toLocaleString('it-IT'),
      platform: message.platform
    };

    let subject = template.subject || '';
    let body = template.body || '';

    // Replace variables
    Object.entries(variables).forEach(([key, value]) => {
      const regex = new RegExp(`\\{${key}\\}|#{${key}}`, 'g');
      subject = subject.replace(regex, value);
      body = body.replace(regex, value);
    });

    return {
      subject: subject.trim(),
      body: body.trim(),
      template: templateName
    };
  }

  async sendReply(originalMessage, reply, context) {
    try {
      const io = context.io;
      if (!io) {
        this.log('Istanza socket.io non disponibile per l\'invio della risposta', 'warn');
        return false;
      }

      // Emit to backend to handle actual sending
      io.emit('auto-reply-request', {
        originalMessage,
        reply,
        platform: originalMessage.platform,
        to: originalMessage.from || originalMessage.sender
      });

      this.log(`Risposta automatica inviata via ${originalMessage.platform} a ${originalMessage.from}`, 'success');
      return true;
    } catch (error) {
      this.log(`Impossibile inviare la risposta automatica: ${error.message}`, 'error');
      return false;
    }
  }

  checkRateLimit(senderId) {
    const now = Date.now();
    const senderLimits = this.rateLimits.get(senderId) || { count: 0, resetTime: now + this.cooldownPeriod };
    
    if (now > senderLimits.resetTime) {
      // Reset the limit
      this.rateLimits.set(senderId, { count: 0, resetTime: now + this.cooldownPeriod });
      return true;
    }
    
    return senderLimits.count < this.maxRepliesPerHour;
  }

  updateRateLimit(senderId) {
    const senderLimits = this.rateLimits.get(senderId) || { count: 0, resetTime: Date.now() + this.cooldownPeriod };
    senderLimits.count++;
    this.rateLimits.set(senderId, senderLimits);
  }

  getRateLimitInfo(senderId) {
    const limits = this.rateLimits.get(senderId);
    if (!limits) return null;
    
    return {
      count: limits.count,
      maxCount: this.maxRepliesPerHour,
      resetTime: new Date(limits.resetTime).toISOString(),
      timeUntilReset: Math.max(0, limits.resetTime - Date.now())
    };
  }

  generateTicketId() {
    return `TK${Date.now().toString().slice(-8)}${Math.random().toString(36).substr(2, 3).toUpperCase()}`;
  }

  // Configuration methods
  enableAutoReply() {
    this.autoReplyEnabled = true;
    this.log('Risposta automatica abilitata globalmente');
  }

  disableAutoReply() {
    this.autoReplyEnabled = false;
    this.log('Risposta automatica disabilitata globalmente');
  }

  enableAIReply() {
    this.aiReplyEnabled = true;
    this.log('Risposta automatica AI abilitata');
  }

  disableAIReply() {
    this.aiReplyEnabled = false;
    this.log('Risposta automatica AI disabilitata');
  }

  isAIReplyEnabled() {
    return this.aiReplyEnabled && aiService.isGeminiAvailable();
  }

  addRule(name, rule) {
    this.rules.set(name, {
      enabled: rule.enabled || false,
      condition: rule.condition,
      template: rule.template,
      platforms: rule.platforms || ['whatsapp', 'outlook'],
      ...rule
    });
    this.log(`Aggiunta regola di risposta automatica: ${name}`);
  }

  enableRule(name) {
    const rule = this.rules.get(name);
    if (rule) {
      rule.enabled = true;
      this.log(`Regola abilitata: ${name}`);
      return true;
    }
    return false;
  }

  disableRule(name) {
    const rule = this.rules.get(name);
    if (rule) {
      rule.enabled = false;
      this.log(`Regola disabilitata: ${name}`);
      return true;
    }
    return false;
  }

  addTemplate(name, template) {
    this.templates.set(name, template);
    this.log(`Template aggiunto: ${name}`);
  }

  getRules() {
    const rules = {};
    this.rules.forEach((rule, name) => {
      rules[name] = {
        enabled: rule.enabled,
        platforms: rule.platforms,
        template: rule.template
      };
    });
    return rules;
  }

  getTemplates() {
    const templates = {};
    this.templates.forEach((template, name) => {
      templates[name] = {
        subject: template.subject,
        variables: template.variables
      };
    });
    return templates;
  }

  setRateLimit(maxRepliesPerHour) {
    this.maxRepliesPerHour = Math.max(1, maxRepliesPerHour);
    this.log(`Limite di frequenza impostato a ${this.maxRepliesPerHour} risposte per ora`);
  }
}

module.exports = AutoReplyAgent;