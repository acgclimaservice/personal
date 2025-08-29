const BaseAgent = require('./baseAgent');
const aiService = require('../services/aiService');

class TaskExtractionAgent extends BaseAgent {
  constructor() {
    super('TaskExtraction', { priority: 3 });
    
    this.taskPatterns = {
      meeting: {
        keywords: ['meeting', 'riunione', 'call', 'conference', 'incontro', 'appuntamento'],
        patterns: [
          /(?:meeting|riunione|call|incontro)\s+(?:on|il|alle?)\s+([^.!?]+)/gi,
          /(?:schedule|pianifica|organizza)\s+(?:a|una|un)?\s*(?:meeting|riunione|call)/gi
        ],
        timePatterns: [
          /(?:at|alle?)\s+(\d{1,2}:\d{2})/gi,
          /(?:on|il)\s+([a-z]+day|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)/gi,
          /(\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}-\d{1,2}-\d{4})/gi
        ]
      },
      deadline: {
        keywords: ['deadline', 'scadenza', 'due', 'entro', 'by', 'before'],
        patterns: [
          /(?:deadline|scadenza|due|entro)\s+(?:by|il|per|on)?\s*([^.!?]+)/gi,
          /(?:complete|completare|finish|finire)\s+(?:by|entro)\s+([^.!?]+)/gi
        ],
        timePatterns: [
          /(?:by|entro|per)\s+([a-z]+day|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)/gi,
          /(\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}-\d{1,2}-\d{4})/gi
        ]
      },
      reminder: {
        keywords: ['remind', 'ricorda', 'ricordami', 'don\'t forget', 'non dimenticare'],
        patterns: [
          /(?:remind|ricorda|ricordami)(?:\s+me)?\s+(?:to|di)\s+([^.!?]+)/gi,
          /(?:don't forget|non dimenticare)\s+(?:to|di)?\s*([^.!?]+)/gi
        ],
        timePatterns: [
          /(?:tomorrow|domani)/gi,
          /(?:next week|prossima settimana)/gi,
          /(?:in|fra|tra)\s+(\d+)\s*(?:days?|giorni|hours?|ore)/gi
        ]
      },
      followup: {
        keywords: ['follow up', 'seguire', 'follow-up', 'check', 'verificare'],
        patterns: [
          /(?:follow up|seguire|follow-up)\s+(?:on|su|with|con)\s+([^.!?]+)/gi,
          /(?:check|verificare|controllare)\s+(?:on|su)\s+([^.!?]+)/gi
        ],
        timePatterns: [
          /(?:in|fra|tra)\s+(\d+)\s*(?:days?|giorni)/gi,
          /(?:next|prossima)\s+(?:week|settimana)/gi
        ]
      },
      todo: {
        keywords: ['todo', 'to do', 'task', 'compito', 'fare', 'need to'],
        patterns: [
          /(?:need to|devo|bisogna)\s+([^.!?]+)/gi,
          /(?:todo|to do|task|compito):?\s*([^.!?]+)/gi,
          /(?:should|dovrei|dovresti)\s+([^.!?]+)/gi
        ]
      }
    };

    this.timeExpressions = {
      'today': () => new Date(),
      'oggi': () => new Date(),
      'tomorrow': () => {
        const date = new Date();
        date.setDate(date.getDate() + 1);
        return date;
      },
      'domani': () => {
        const date = new Date();
        date.setDate(date.getDate() + 1);
        return date;
      },
      'next week': () => {
        const date = new Date();
        date.setDate(date.getDate() + 7);
        return date;
      },
      'prossima settimana': () => {
        const date = new Date();
        date.setDate(date.getDate() + 7);
        return date;
      }
    };

    this.priorityKeywords = {
      high: ['urgent', 'asap', 'critical', 'importante', 'urgente', 'critico'],
      medium: ['important', 'priority', 'priorità', 'significativo'],
      low: ['when possible', 'eventually', 'quando possibile', 'eventualmente']
    };
  }

  async execute(message, context) {
    const content = (message.content || '').toLowerCase();
    const subject = (message.subject || '').toLowerCase();
    const fullText = `${subject} ${content}`.trim();
    
    if (!fullText) {
      return { 
        tasks: [], 
        reason: 'Nessun contenuto da analizzare',
        extractedCount: 0,
        method: 'none'
      };
    }

    // Prova prima con Gemini AI se disponibile
    if (aiService.isGeminiAvailable()) {
      try {
        this.log(`Utilizzo Gemini AI per estrarre i compiti dal messaggio ${message.id}`);
        const aiResult = await aiService.extractTasksWithGemini(message);
        
        if (aiResult.tasks && aiResult.tasks.length > 0) {
          // Processo i task AI con metadati aggiuntivi
          const processedTasks = aiResult.tasks.map((task, index) => ({
            ...task,
            id: this.generateTaskId(),
            sequenceId: index + 1,
            extractedAt: new Date(),
            source: {
              messageId: message.id,
              platform: message.platform,
              method: 'gemini-ai'
            },
            context: this.addTaskContext(message, task),
            confidence: 0.85 // Alta confidenza per AI
          }));

          this.log(`Gemini ha estratto ${processedTasks.length} compiti dal messaggio ${message.id}`);
          
          return {
            tasks: processedTasks,
            extractedCount: processedTasks.length,
            method: 'gemini-ai',
            metadata: {
              messageId: message.id,
              platform: message.platform,
              timestamp: message.timestamp,
              taskDensity: processedTasks.length / fullText.split(/\s+/).length
            }
          };
        } else {
          this.log(`Gemini non ha trovato compiti nel messaggio ${message.id}`);
          return {
            tasks: [],
            extractedCount: 0,
            method: 'gemini-ai',
            reason: 'Nessun compito rilevato da AI'
          };
        }
      } catch (error) {
        this.log(`Errore con Gemini AI, utilizzo il metodo tradizionale: ${error.message}`, 'error');
      }
    }

    // Fallback al metodo originale basato su pattern
    this.log(`Utilizzo l'estrazione compiti basata su pattern per il messaggio ${message.id}`);

    const tasks = [];
    const extractionDetails = {
      totalMatches: 0,
      patternMatches: {},
      timeExtractions: 0,
      priorityDetections: 0
    };

    // Extract tasks by type
    for (const [taskType, config] of Object.entries(this.taskPatterns)) {
      const typeTasks = this.extractTasksByType(fullText, taskType, config, message);
      tasks.push(...typeTasks);
      
      extractionDetails.patternMatches[taskType] = typeTasks.length;
      extractionDetails.totalMatches += typeTasks.length;
    }

    // Post-process tasks
    const processedTasks = this.postProcessTasks(tasks, message, context);

    // Add metadata
    const result = {
      tasks: processedTasks,
      extractedCount: processedTasks.length,
      extractionDetails,
      method: 'rules',
      metadata: {
        messageId: message.id,
        platform: message.platform,
        timestamp: message.timestamp,
        hasSchedulingKeywords: this.hasSchedulingKeywords(fullText),
        hasDateTimeReferences: this.hasDateTimeReferences(fullText),
        taskDensity: processedTasks.length / fullText.split(/\s+/).length
      }
    };

    if (processedTasks.length > 0) {
      this.log(`Estratti ${processedTasks.length} compiti dal messaggio ${message.id}`);
    }

    return result;
  }

  extractTasksByType(text, taskType, config, message) {
    const tasks = [];
    
    // Check for keyword presence first
    const hasKeywords = config.keywords.some(keyword => 
      text.includes(keyword.toLowerCase())
    );
    
    if (!hasKeywords) {
      return tasks;
    }

    // Extract using patterns
    config.patterns.forEach((pattern, patternIndex) => {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const taskText = match[1] ? match[1].trim() : match[0].trim();
        
        if (taskText.length > 5) { // Ignore very short matches
          const task = {
            id: this.generateTaskId(),
            type: taskType,
            content: this.cleanTaskContent(taskText),
            originalText: match[0],
            confidence: this.calculateTaskConfidence(taskText, taskType, config),
            extractedAt: new Date(),
            source: {
              messageId: message.id,
              platform: message.platform,
              patternIndex
            }
          };

          // Extract time information
          const timeInfo = this.extractTimeInfo(text, taskText);
          if (timeInfo) {
            task.timeInfo = timeInfo;
          }

          // Determine priority
          task.priority = this.determinePriority(taskText, message);

          // Add context from message classification
          task.context = this.addTaskContext(message, task);

          tasks.push(task);
        }
      }
      
      // Reset regex
      pattern.lastIndex = 0;
    });

    return tasks;
  }

  extractTimeInfo(fullText, taskText) {
    const timeInfo = {
      dates: [],
      times: [],
      relativeTimes: [],
      parsed: null
    };

    // Extract dates (DD/MM/YYYY or DD-MM-YYYY)
    const datePattern = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})/g;
    let dateMatch;
    while ((dateMatch = datePattern.exec(taskText)) !== null) {
      timeInfo.dates.push(dateMatch[1]);
      try {
        const parsedDate = this.parseDate(dateMatch[1]);
        if (parsedDate) {
          timeInfo.parsed = parsedDate;
        }
      } catch (e) {
        // Ignore parsing errors
      }
    }

    // Extract times (HH:MM)
    const timePattern = /(\d{1,2}:\d{2})/g;
    let timeMatch;
    while ((timeMatch = timePattern.exec(taskText)) !== null) {
      timeInfo.times.push(timeMatch[1]);
    }

    // Extract relative times
    Object.keys(this.timeExpressions).forEach(expression => {
      if (taskText.includes(expression) || fullText.includes(expression)) {
        timeInfo.relativeTimes.push(expression);
        if (!timeInfo.parsed) {
          try {
            timeInfo.parsed = this.timeExpressions[expression]();
          } catch (e) {
            // Ignore errors
          }
        }
      }
    });

    // Extract duration-based times (in X days, fra X giorni)
    const durationPattern = /(?:in|fra|tra)\s+(\d+)\s*(?:days?|giorni|hours?|ore|minutes?|minuti)/gi;
    let durationMatch;
    while ((durationMatch = durationPattern.exec(fullText)) !== null) {
      const amount = parseInt(durationMatch[1]);
      const unit = durationMatch[0].toLowerCase();
      
      timeInfo.relativeTimes.push(durationMatch[0]);
      
      if (!timeInfo.parsed && amount) {
        const date = new Date();
        if (unit.includes('day') || unit.includes('giorni')) {
          date.setDate(date.getDate() + amount);
        } else if (unit.includes('hour') || unit.includes('ore')) {
          date.setHours(date.getHours() + amount);
        } else if (unit.includes('minute') || unit.includes('minuti')) {
          date.setMinutes(date.getMinutes() + amount);
        }
        timeInfo.parsed = date;
      }
    }

    return Object.keys(timeInfo).some(key => 
      Array.isArray(timeInfo[key]) ? timeInfo[key].length > 0 : timeInfo[key]
    ) ? timeInfo : null;
  }

  parseDate(dateString) {
    // Handle DD/MM/YYYY and DD-MM-YYYY formats
    const parts = dateString.split(/[\/\-]/);
    if (parts.length === 3) {
      const day = parseInt(parts[0]);
      const month = parseInt(parts[1]) - 1; // Month is 0-indexed
      const year = parseInt(parts[2]);
      
      if (year > 1900 && month >= 0 && month <= 11 && day >= 1 && day <= 31) {
        return new Date(year, month, day);
      }
    }
    return null;
  }

  determinePriority(taskText, message) {
    const text = taskText.toLowerCase();
    const messageContent = (message.content || '').toLowerCase();
    const fullText = `${text} ${messageContent}`;

    for (const [priority, keywords] of Object.entries(this.priorityKeywords)) {
      if (keywords.some(keyword => fullText.includes(keyword))) {
        return priority;
      }
    }

    // Default priority based on task type and timing
    if (text.includes('deadline') || text.includes('scadenza')) {
      return 'high';
    }
    
    if (text.includes('meeting') || text.includes('riunione')) {
      return 'medium';
    }
    
    return 'medium';
  }

  calculateTaskConfidence(taskText, taskType, config) {
    let confidence = 0.5; // Base confidence
    
    // Increase confidence based on keyword matches
    const keywordMatches = config.keywords.filter(keyword => 
      taskText.toLowerCase().includes(keyword)
    ).length;
    confidence += (keywordMatches * 0.1);
    
    // Increase confidence for time references
    if (this.hasDateTimeReferences(taskText)) {
      confidence += 0.2;
    }
    
    // Increase confidence for specific patterns
    if (taskText.length > 10 && taskText.length < 100) {
      confidence += 0.1;
    }
    
    // Decrease confidence for very short or very long extractions
    if (taskText.length < 5) {
      confidence -= 0.3;
    } else if (taskText.length > 200) {
      confidence -= 0.2;
    }
    
    return Math.min(Math.max(confidence, 0), 1);
  }

  cleanTaskContent(content) {
    return content
      .replace(/^\W+|\W+$/g, '') // Remove leading/trailing punctuation
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  addTaskContext(message, task) {
    return {
      sender: message.fromName || message.sender_name || message.from,
      platform: message.platform,
      messageTimestamp: message.timestamp,
      isFromSelf: message.type === 'sent',
      messageSubject: message.subject
    };
  }

  postProcessTasks(tasks, message, context) {
    // Remove duplicates
    const uniqueTasks = this.removeDuplicateTasks(tasks);
    
    // Sort by priority and confidence
    uniqueTasks.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
      
      if (priorityDiff !== 0) return priorityDiff;
      return b.confidence - a.confidence;
    });
    
    // Add sequential IDs
    uniqueTasks.forEach((task, index) => {
      task.sequenceId = index + 1;
    });
    
    return uniqueTasks;
  }

  removeDuplicateTasks(tasks) {
    const seen = new Set();
    return tasks.filter(task => {
      const key = `${task.type}:${task.content.toLowerCase()}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  hasSchedulingKeywords(text) {
    const schedulingKeywords = [
      'schedule', 'pianifica', 'book', 'prenota', 'arrange', 'organizza',
      'set up', 'impostare', 'calendar', 'calendario'
    ];
    
    return schedulingKeywords.some(keyword => text.includes(keyword));
  }

  hasDateTimeReferences(text) {
    const patterns = [
      /\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}/, // Dates
      /\d{1,2}:\d{2}/, // Times
      /(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i,
      /(?:lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)/i,
      /(?:today|tomorrow|yesterday|domani|oggi|ieri)/i,
      /(?:next|prossima)\s+(?:week|settimana)/i
    ];
    
    return patterns.some(pattern => pattern.test(text));
  }

  generateTaskId() {
    return `task_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
  }

  // Configuration methods
  addTaskPattern(type, pattern) {
    if (!this.taskPatterns[type]) {
      this.taskPatterns[type] = { keywords: [], patterns: [], timePatterns: [] };
    }
    
    this.taskPatterns[type].patterns.push(pattern);
    this.log(`Aggiunto pattern per il tipo di compito: ${type}`);
  }

  addKeywords(type, keywords) {
    if (this.taskPatterns[type]) {
      this.taskPatterns[type].keywords.push(...keywords);
      this.log(`Aggiunte ${keywords.length} parole chiave al tipo ${type}`);
    }
  }

  getTaskTypes() {
    return Object.keys(this.taskPatterns);
  }

  getExtractionStats() {
    return {
      taskTypes: this.getTaskTypes().length,
      totalPatterns: Object.values(this.taskPatterns)
        .reduce((sum, config) => sum + config.patterns.length, 0),
      totalKeywords: Object.values(this.taskPatterns)
        .reduce((sum, config) => sum + config.keywords.length, 0)
    };
  }
}

module.exports = TaskExtractionAgent;