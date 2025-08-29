const messageService = require('../services/messageService');

class TruecallerConnector {
  constructor() {
    this.isConnected = false;
    this.io = null;
    this.missedCalls = [];
  }

  initialize(io) {
    this.io = io;
    console.log('Truecaller connector initialized (mock implementation)');
    
    // Mock: Simula controllo chiamate perse ogni 5 minuti
    setInterval(() => {
      this.checkMissedCalls();
    }, 5 * 60 * 1000);
  }

  async checkMissedCalls() {
    // TODO: Integrare con API reale per chiamate perse
    // Per ora implementazione mock per testing
    
    const mockMissedCalls = [
      {
        number: '393920769562',
        name: 'GIORGIO Rimorchio PREDA',
        timestamp: new Date(),
        duration: 0 // 0 = chiamata senza risposta
      }
    ];

    for (const call of mockMissedCalls) {
      if (!this.hasProcessedCall(call)) {
        await this.sendMissedCallMessage(call);
        this.markCallAsProcessed(call);
      }
    }
  }

  async sendMissedCallMessage(call) {
    try {
      const message = {
        id: `truecaller_${call.number}_${Date.now()}`,
        platform: 'truecaller',
        from: call.number,
        fromName: call.name || 'Numero sconosciuto',
        to: 'system',
        content: `📞 Chiamata senza risposta da ${call.name || call.number} alle ${call.timestamp.toLocaleTimeString('it-IT')}`,
        timestamp: call.timestamp.toISOString(),
        type: 'missed_call',
        isUnread: true,
        priority: 'normal'
      };

      // Salva nel database
      await messageService.saveMessage(message);

      // Notifica il frontend
      if (this.io) {
        this.io.emit('new-message', message);
      }

      console.log(`Truecaller: Messaggio creato per chiamata senza risposta da ${call.name}`);
    } catch (error) {
      console.error('Errore invio messaggio chiamata senza risposta:', error);
    }
  }

  hasProcessedCall(call) {
    return this.missedCalls.some(processed => 
      processed.number === call.number && 
      Math.abs(processed.timestamp - call.timestamp) < 60000 // 1 minuto
    );
  }

  markCallAsProcessed(call) {
    this.missedCalls.push({
      number: call.number,
      timestamp: call.timestamp
    });

    // Mantieni solo le ultime 100 chiamate elaborate
    if (this.missedCalls.length > 100) {
      this.missedCalls = this.missedCalls.slice(-100);
    }
  }

  // Metodo per integrare con webhook esterno
  async handleWebhookCall(callData) {
    if (callData.status === 'missed' || callData.duration === 0) {
      await this.sendMissedCallMessage({
        number: callData.caller_number,
        name: callData.caller_name,
        timestamp: new Date(callData.timestamp),
        duration: callData.duration
      });
    }
  }

  // Metodi per configurazione
  getStatus() {
    return {
      connected: this.isConnected,
      platform: 'truecaller',
      features: ['missed_call_notifications'],
      processed_calls: this.missedCalls.length
    };
  }

  async connect() {
    // TODO: Implementare connessione reale a Truecaller API o sistema VOIP
    this.isConnected = true;
    console.log('Truecaller connector connesso (modalità demo)');
    return { success: true, message: 'Connesso in modalità demo' };
  }

  async disconnect() {
    this.isConnected = false;
    console.log('Truecaller connector disconnesso');
    return { success: true };
  }
}

module.exports = new TruecallerConnector();