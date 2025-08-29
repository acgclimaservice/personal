const MessageClassificationAgent = require('./messageClassificationAgent');
const AutoReplyAgent = require('./autoReplyAgent');
const SentimentAnalysisAgent = require('./sentimentAnalysisAgent');
const TaskExtractionAgent = require('./taskExtractionAgent');
const ReplySuggestionAgent = require('./replySuggestionAgent');
const conversationService = require('../services/conversationService');

class AgentManager {
  constructor() {
    this.agents = new Map();
    this.pipeline = [];
    this.isProcessing = false;
    this.messageQueue = [];
    
    this.initializeAgents();
  }

  initializeAgents() {
    const agents = [
      new MessageClassificationAgent(),
      new SentimentAnalysisAgent(),
      new TaskExtractionAgent(),
      new AutoReplyAgent(),
      new ReplySuggestionAgent()
    ];

    agents.forEach(agent => {
      this.agents.set(agent.name, agent);
      this.pipeline.push(agent.name);
    });

    console.log(`Initialized ${agents.length} AI agents`);
  }

  async processMessage(message, io = null) {
    try {
      console.log(`🔄 AgentManager: Starting processing for message ${message.id} from ${message.platform}`);
      
      // Get conversation context for better AI analysis
      const conversationContext = await conversationService.getConversationContext(message, 5);
      console.log(`📚 Conversation context loaded: ${conversationContext.length} previous messages`);
      
      const context = {
        timestamp: new Date(),
        io,
        results: {},
        conversationHistory: conversationContext
      };

      // Process message through all agents in pipeline
      console.log(`🤖 Processing through ${this.pipeline.length} agents: ${this.pipeline.join(', ')}`);
      
      for (const agentName of this.pipeline) {
        const agent = this.agents.get(agentName);
        
        if (agent && agent.isEnabled()) {
          try {
            console.log(`⚙️ Running agent: ${agentName}`);
            const result = await agent.process(message, context);
            if (result) {
              console.log(`✅ Agent ${agentName} completed successfully`);
              context.results[agentName] = result;
              
              // Emit agent result to frontend
              if (io) {
                io.emit('agent-result', {
                  agent: agentName,
                  messageId: message.id,
                  result
                });
              }
            } else {
              console.log(`ℹ️ Agent ${agentName} returned no result`);
            }
          } catch (error) {
            console.error(`❌ Agent ${agentName} failed:`, error);
            context.results[agentName] = { error: error.message };
          }
        } else {
          console.log(`⏭️ Skipping disabled or missing agent: ${agentName}`);
        }
      }

      return context.results;
    } catch (error) {
      console.error('Error in agent processing:', error);
      throw error;
    }
  }

  getAgent(name) {
    return this.agents.get(name);
  }

  getAllAgents() {
    return Array.from(this.agents.values()).map(agent => ({
      name: agent.name,
      enabled: agent.isEnabled(),
      priority: agent.priority,
      stats: agent.getStats()
    }));
  }

  enableAgent(name) {
    const agent = this.agents.get(name);
    if (agent) {
      agent.enable();
      return true;
    }
    return false;
  }

  disableAgent(name) {
    const agent = this.agents.get(name);
    if (agent) {
      agent.disable();
      return true;
    }
    return false;
  }

  configureAgent(name, config) {
    const agent = this.agents.get(name);
    if (agent) {
      agent.configure(config);
      return true;
    }
    return false;
  }

  getAgentLogs(name, limit = 50) {
    const agent = this.agents.get(name);
    return agent ? agent.getLogs(limit) : [];
  }

  getAllStats() {
    const stats = {};
    this.agents.forEach((agent, name) => {
      stats[name] = agent.getStats();
    });
    return stats;
  }

  setPipeline(agentNames) {
    // Validate all agents exist
    const validAgents = agentNames.filter(name => this.agents.has(name));
    if (validAgents.length === agentNames.length) {
      this.pipeline = agentNames;
      console.log('Pipeline updated:', this.pipeline);
      return true;
    }
    return false;
  }

  getPipeline() {
    return this.pipeline;
  }

  async healthCheck() {
    const health = {
      status: 'healthy',
      agents: {},
      totalProcessed: 0,
      totalSuccessful: 0
    };

    this.agents.forEach((agent, name) => {
      const stats = agent.getStats();
      health.agents[name] = {
        enabled: agent.isEnabled(),
        processed: stats.processed,
        successful: stats.successful,
        failed: stats.failed,
        successRate: stats.successRate
      };
      
      health.totalProcessed += stats.processed;
      health.totalSuccessful += stats.successful;
    });

    return health;
  }

  // Batch process multiple messages
  async processMessages(messages, io = null) {
    const results = {};
    
    for (const message of messages) {
      try {
        results[message.id] = await this.processMessage(message, io);
      } catch (error) {
        results[message.id] = { error: error.message };
      }
    }
    
    return results;
  }
}

module.exports = new AgentManager();