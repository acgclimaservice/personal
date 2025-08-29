const BaseAgent = require('./baseAgent');
const aiService = require('../services/aiService');

class SentimentAnalysisAgent extends BaseAgent {
  constructor() {
    super('SentimentAnalysis', { priority: 2 });
    
    this.positiveWords = [
      'grazie', 'ottimo', 'perfetto', 'fantastico', 'eccellente', 'bravissimo',
      'felice', 'contento', 'soddisfatto', 'meraviglioso', 'stupendo',
      'thank', 'thanks', 'great', 'excellent', 'perfect', 'awesome',
      'happy', 'love', 'amazing', 'wonderful', 'fantastic'
    ];
    
    this.negativeWords = [
      'problema', 'errore', 'sbagliato', 'male', 'pessimo', 'terribile',
      'arrabbiato', 'deluso', 'insoddisfatto', 'lamentela', 'reclamo',
      'problem', 'error', 'wrong', 'bad', 'terrible', 'horrible',
      'angry', 'disappointed', 'upset', 'frustrated', 'complaint'
    ];
    
    this.intensifiers = [
      'molto', 'estremamente', 'incredibilmente', 'davvero', 'veramente',
      'super', 'ultra', 'really', 'very', 'extremely', 'incredibly', 'totally'
    ];
    
    this.negators = [
      'non', 'no', 'never', 'not', 'niente', 'nulla'
    ];

    this.emoticons = {
      positive: ['😊', '😁', '😄', '👍', '❤️', '💚', '🎉', '✨', ':)', ':D', '👌'],
      negative: ['😞', '😢', '😠', '👎', '💔', '😤', ':(', ':/']
    };
  }

  async execute(message, context) {
    const content = (message.content || '').toLowerCase();
    const subject = (message.subject || '').toLowerCase();
    const fullText = `${subject} ${content}`.trim();
    
    if (!fullText) {
      return { 
        sentiment: 'NEUTRAL', 
        confidence: 0, 
        reason: 'Nessun contenuto da analizzare',
        scores: { positive: 0, negative: 0, neutral: 1 },
        method: 'none'
      };
    }

    // Prova prima con Claude AI se disponibile
    if (aiService.isClaudeAvailable()) {
      try {
        this.log(`Utilizzo Claude AI per analizzare il sentiment del messaggio ${message.id}`);
        const aiResult = await aiService.analyzeSentimentWithClaude(message, context);
        
        this.log(`Claude ha analizzato il sentiment del messaggio ${message.id}: ${aiResult.sentiment} (confidenza: ${aiResult.confidence})`);
        
        return {
          sentiment: aiResult.sentiment,
          confidence: aiResult.confidence,
          scores: aiResult.scores,
          reason: aiResult.reason,
          method: 'claude-ai',
          metadata: {
            wordCount: fullText.split(/\s+/).length,
            hasEmoticons: /[😊😁😄👍❤️💚🎉✨😞😢😠👎💔😤]/.test(message.content || ''),
            platform: message.platform,
            messageLength: fullText.length
          }
        };
      } catch (error) {
        this.log(`Errore nell'analisi sentiment con Claude AI, utilizzo il metodo tradizionale: ${error.message}`, 'error');
      }
    }

    // Fallback al metodo originale
    this.log(`Utilizzo l'analisi sentiment basata su regole per il messaggio ${message.id}`);

    const analysis = this.analyzeSentiment(fullText);
    const emoticonAnalysis = this.analyzeEmoticons(message.content || '');
    const contextualAnalysis = this.analyzeContext(message, context);
    
    // Combine all analyses
    const combinedScore = this.combineAnalyses(analysis, emoticonAnalysis, contextualAnalysis);
    
    const result = {
      sentiment: this.determineSentiment(combinedScore),
      confidence: this.calculateConfidence(combinedScore),
      scores: combinedScore,
      method: 'rules',
      details: {
        wordBased: analysis,
        emoticonBased: emoticonAnalysis,
        contextBased: contextualAnalysis
      },
      metadata: {
        wordCount: fullText.split(/\s+/).length,
        hasEmoticons: emoticonAnalysis.hasEmoticons,
        platform: message.platform,
        messageLength: fullText.length
      }
    };

    this.log(`Sentiment analizzato per il messaggio ${message.id}: ${result.sentiment} (confidenza: ${result.confidence})`);
    return result;
  }

  analyzeSentiment(text) {
    const words = text.toLowerCase().split(/\s+/);
    let positiveScore = 0;
    let negativeScore = 0;
    let foundWords = { positive: [], negative: [] };
    let currentIntensifier = 1;
    let isNegated = false;

    for (let i = 0; i < words.length; i++) {
      const word = words[i].replace(/[^\w]/g, ''); // Remove punctuation
      
      // Check for intensifiers
      if (this.intensifiers.includes(word)) {
        currentIntensifier = 1.5;
        continue;
      }
      
      // Check for negators
      if (this.negators.includes(word)) {
        isNegated = true;
        continue;
      }
      
      // Check for positive words
      if (this.positiveWords.includes(word)) {
        let score = 1 * currentIntensifier;
        if (isNegated) {
          score = -score;
          negativeScore += Math.abs(score);
          foundWords.negative.push(word);
        } else {
          positiveScore += score;
          foundWords.positive.push(word);
        }
      }
      
      // Check for negative words
      else if (this.negativeWords.includes(word)) {
        let score = 1 * currentIntensifier;
        if (isNegated) {
          score = -score;
          positiveScore += Math.abs(score);
          foundWords.positive.push(word);
        } else {
          negativeScore += score;
          foundWords.negative.push(word);
        }
      }
      
      // Reset modifiers after processing a sentiment word
      if (this.positiveWords.includes(word) || this.negativeWords.includes(word)) {
        currentIntensifier = 1;
        isNegated = false;
      }
    }

    const total = positiveScore + negativeScore;
    return {
      positive: total > 0 ? positiveScore / total : 0,
      negative: total > 0 ? negativeScore / total : 0,
      neutral: total === 0 ? 1 : 0,
      foundWords,
      rawScores: { positive: positiveScore, negative: negativeScore }
    };
  }

  analyzeEmoticons(text) {
    let positiveCount = 0;
    let negativeCount = 0;

    this.emoticons.positive.forEach(emoticon => {
      const count = (text.match(new RegExp(this.escapeRegExp(emoticon), 'g')) || []).length;
      positiveCount += count;
    });

    this.emoticons.negative.forEach(emoticon => {
      const count = (text.match(new RegExp(this.escapeRegExp(emoticon), 'g')) || []).length;
      negativeCount += count;
    });

    const total = positiveCount + negativeCount;
    return {
      hasEmoticons: total > 0,
      positive: total > 0 ? positiveCount / total : 0,
      negative: total > 0 ? negativeCount / total : 0,
      neutral: total === 0 ? 1 : 0,
      counts: { positive: positiveCount, negative: negativeCount }
    };
  }

  analyzeContext(message, context) {
    let contextScore = { positive: 0, negative: 0, neutral: 1 };
    const factors = [];

    // Time-based analysis
    const hour = new Date(message.timestamp).getHours();
    if (hour >= 6 && hour <= 10) {
      // Morning messages tend to be more positive
      contextScore.positive += 0.1;
      factors.push('morning_time');
    } else if (hour >= 22 || hour <= 5) {
      // Late night messages might be more urgent/negative
      contextScore.negative += 0.1;
      factors.push('late_night');
    }

    // Classification context
    const classification = context.results?.MessageClassification;
    if (classification) {
      switch (classification.category) {
        case 'URGENT':
          contextScore.negative += 0.2;
          factors.push('urgent_category');
          break;
        case 'SPAM':
          contextScore.negative += 0.3;
          factors.push('spam_category');
          break;
        case 'PROMOTIONAL':
          contextScore.positive += 0.1;
          factors.push('promotional_category');
          break;
        case 'SUPPORT':
          contextScore.negative += 0.1;
          factors.push('support_category');
          break;
      }
    }

    // Platform-based context
    if (message.platform === 'whatsapp') {
      // WhatsApp messages tend to be more informal/personal
      contextScore.positive += 0.05;
      factors.push('whatsapp_platform');
    }

    // Message length context
    const contentLength = (message.content || '').length;
    if (contentLength > 500) {
      // Very long messages might indicate complaints or detailed issues
      contextScore.negative += 0.1;
      factors.push('long_message');
    }

    // Normalize scores
    const total = contextScore.positive + contextScore.negative;
    if (total > 0) {
      contextScore.positive = contextScore.positive / (total + 1);
      contextScore.negative = contextScore.negative / (total + 1);
      contextScore.neutral = 1 / (total + 1);
    }

    return {
      ...contextScore,
      factors
    };
  }

  combineAnalyses(wordAnalysis, emoticonAnalysis, contextAnalysis) {
    const weights = {
      word: 0.6,
      emoticon: 0.3,
      context: 0.1
    };

    return {
      positive: (wordAnalysis.positive * weights.word) +
                (emoticonAnalysis.positive * weights.emoticon) +
                (contextAnalysis.positive * weights.context),
      negative: (wordAnalysis.negative * weights.word) +
                (emoticonAnalysis.negative * weights.emoticon) +
                (contextAnalysis.negative * weights.context),
      neutral: (wordAnalysis.neutral * weights.word) +
               (emoticonAnalysis.neutral * weights.emoticon) +
               (contextAnalysis.neutral * weights.context)
    };
  }

  determineSentiment(scores) {
    const threshold = 0.1; // Minimum difference to classify as positive/negative
    
    if (scores.positive > scores.negative + threshold) {
      return 'POSITIVE';
    } else if (scores.negative > scores.positive + threshold) {
      return 'NEGATIVE';
    } else {
      return 'NEUTRAL';
    }
  }

  calculateConfidence(scores) {
    const maxScore = Math.max(scores.positive, scores.negative, scores.neutral);
    const secondMaxScore = [scores.positive, scores.negative, scores.neutral]
      .sort((a, b) => b - a)[1];
    
    // Confidence is based on how much the top score differs from the second
    const confidence = maxScore - secondMaxScore;
    return Math.min(Math.max(confidence, 0), 1);
  }

  escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Configuration methods
  addPositiveWords(words) {
    this.positiveWords.push(...words);
    this.log(`Aggiunte ${words.length} parole positive`);
  }

  addNegativeWords(words) {
    this.negativeWords.push(...words);
    this.log(`Aggiunte ${words.length} parole negative`);
  }

  addEmoticons(type, emoticons) {
    if (this.emoticons[type]) {
      this.emoticons[type].push(...emoticons);
      this.log(`Aggiunte ${emoticons.length} emoticon di tipo ${type}`);
    }
  }

  getWordLists() {
    return {
      positive: this.positiveWords,
      negative: this.negativeWords,
      intensifiers: this.intensifiers,
      negators: this.negators
    };
  }

  getEmoticonLists() {
    return this.emoticons;
  }

  // Batch analysis for multiple messages
  async analyzeMultiple(messages, context) {
    const results = {};
    for (const message of messages) {
      results[message.id] = await this.execute(message, context);
    }
    return results;
  }
}

module.exports = SentimentAnalysisAgent;