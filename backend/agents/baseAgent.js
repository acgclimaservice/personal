class BaseAgent {
  constructor(name, config = {}) {
    this.name = name;
    this.enabled = config.enabled || true;
    this.priority = config.priority || 1;
    this.logs = [];
    this.stats = {
      processed: 0,
      successful: 0,
      failed: 0,
      startTime: new Date()
    };
  }

  async process(message, context = {}) {
    if (!this.enabled) {
      return null;
    }

    try {
      this.log(`Processing message: ${message.id}`, 'info');
      this.stats.processed++;
      
      const result = await this.execute(message, context);
      
      if (result) {
        this.stats.successful++;
        this.log(`Successfully processed message: ${message.id}`, 'success');
      }
      
      return result;
    } catch (error) {
      this.stats.failed++;
      this.log(`Error processing message ${message.id}: ${error.message}`, 'error');
      throw error;
    }
  }

  async execute(message, context) {
    throw new Error('execute method must be implemented by subclass');
  }

  log(message, level = 'info') {
    const logEntry = {
      timestamp: new Date(),
      level,
      message,
      agent: this.name
    };
    
    this.logs.push(logEntry);
    
    // Keep only last 100 logs
    if (this.logs.length > 100) {
      this.logs = this.logs.slice(-100);
    }
    
    console.log(`[${this.name}] ${level.toUpperCase()}: ${message}`);
  }

  getStats() {
    const runtime = new Date() - this.stats.startTime;
    const successRate = this.stats.processed > 0 
      ? (this.stats.successful / this.stats.processed * 100).toFixed(2) 
      : 0;
      
    return {
      ...this.stats,
      runtime: Math.floor(runtime / 1000),
      successRate: `${successRate}%`
    };
  }

  getLogs(limit = 50) {
    return this.logs.slice(-limit);
  }

  enable() {
    this.enabled = true;
    this.log('Agent enabled');
  }

  disable() {
    this.enabled = false;
    this.log('Agent disabled');
  }

  isEnabled() {
    return this.enabled;
  }

  configure(config) {
    Object.keys(config).forEach(key => {
      if (this.hasOwnProperty(key)) {
        this[key] = config[key];
        this.log(`Configuration updated: ${key} = ${config[key]}`);
      }
    });
  }
}

module.exports = BaseAgent;