const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const messageService = require('../services/messageService');
const agentManager = require('../agents/agentManager');

class WhatsAppBusinessConnector {
  constructor() {
    this.client = null;
    this.qrCodeData = null;
    this.isReady = false;
    this.io = null;
  }

  initialize(io) {
    this.io = io;
    this.client = new Client({
      authStrategy: new LocalAuth({
        clientId: 'whatsapp-business-client'
      }),
      puppeteer: {
        headless: true,
        args: [
          '--no-sandbox', 
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--single-process',
          '--disable-gpu'
        ]
      },
      webVersionCache: {
        type: 'remote',
        remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html'
      }
    });

    this.client.on('qr', (qr) => {
      console.log('WhatsApp Business QR Code generated');
      qrcode.generate(qr, { small: true });
      this.qrCodeData = qr;
      if (this.io) {
        this.io.emit('whatsapp-business-qr', { qr });
      }
    });

    this.client.on('ready', () => {
      console.log('WhatsApp Business Client is ready!');
      this.isReady = true;
      this.qrCodeData = null;
      if (this.io) {
        this.io.emit('whatsapp-business-ready');
      }
    });

    this.client.on('message', async (message) => {
      try {
        // Skip messages sent by us (avoid duplicates)
        if (message.fromMe) {
          return;
        }

        // Filter out status/story messages
        if (this.shouldSkipMessage(message)) {
          console.log('WhatsApp Business: Messaggio filtrato (status/story)');
          return;
        }

        const contact = await message.getContact();
        
        // Try multiple ways to get contact name
        let contactName = 'Sconosciuto';
        if (contact.name) {
          contactName = contact.name;
        } else if (contact.pushname) {
          contactName = contact.pushname;
        } else if (contact.verifiedName) {
          contactName = contact.verifiedName;
        } else if (contact.shortName) {
          contactName = contact.shortName;
        } else {
          // Try to get chat info for better name resolution
          try {
            const chat = await message.getChat();
            if (chat.name && chat.name !== chat.id.user) {
              contactName = chat.name;
            }
          } catch (chatError) {
            console.log('Could not get chat info for name resolution');
          }
        }

        const messageData = {
          id: message.id._serialized,
          platform: 'whatsapp-business',
          from: this.formatPhoneNumber(contact.number),
          fromName: contactName,
          content: message.body,
          timestamp: new Date(message.timestamp * 1000),
          type: message.type
        };

        await messageService.saveMessage(messageData);
        
        // Process message through AI agents
        if (this.io) {
          try {
            const agentResults = await agentManager.processMessage(messageData, this.io);
            messageData.agentResults = agentResults;
          } catch (error) {
            console.error('Agent processing failed:', error);
          }
          
          this.io.emit('new-message', messageData);
        }
      } catch (error) {
        console.error('Error processing WhatsApp Business message:', error);
      }
    });

    this.client.on('authenticated', () => {
      console.log('WhatsApp Business authenticated');
      this.retryCount = 0; // Reset retry count on successful auth
    });

    this.client.on('auth_failure', (msg) => {
      console.error('WhatsApp Business authentication failed:', msg);
      this.isReady = false;
      if (this.io) {
        this.io.emit('whatsapp-business-auth-failed', { error: msg });
      }
    });

    this.client.on('disconnected', (reason) => {
      console.log('WhatsApp Business Client was logged out:', reason);
      this.isReady = false;
      if (this.io) {
        this.io.emit('whatsapp-business-disconnected', { reason });
      }
      
      // Auto-riconnessione con backoff esponenziale
      this.scheduleReconnection();
    });

    // Gestione errori di connessione
    this.client.on('change_state', (state) => {
      console.log('WhatsApp Business connection state changed:', state);
    });

    // Heartbeat per mantenere la connessione attiva
    this.setupHeartbeat();

    this.client.initialize();
  }

  async sendMessage(to, message) {
    if (!this.isReady) {
      throw new Error('WhatsApp Business client not ready');
    }

    try {
      // Convert phone number to WhatsApp format
      let phoneNumber = to;
      
      // Remove + and spaces, keep only numbers
      phoneNumber = phoneNumber.replace(/[^\d]/g, '');
      
      // For Italian numbers starting with 0383, add 39 prefix if missing
      if (phoneNumber.startsWith('0383') && phoneNumber.length === 10) {
        phoneNumber = '39' + phoneNumber;
      }
      // For numbers already with country code starting with 390383
      else if (phoneNumber.startsWith('390383')) {
        // Already formatted correctly
      }
      // For international numbers, ensure proper format
      else if (!phoneNumber.startsWith('39') && phoneNumber.length === 10) {
        phoneNumber = '39' + phoneNumber;
      }
      
      const chatId = phoneNumber.includes('@c.us') ? phoneNumber : `${phoneNumber}@c.us`;
      const sentMessage = await this.client.sendMessage(chatId, message);
      
      const messageData = {
        id: sentMessage.id._serialized,
        platform: 'whatsapp-business',
        to: this.formatPhoneNumber(to),
        content: message,
        timestamp: new Date(),
        type: 'sent'
      };

      await messageService.saveMessage(messageData);
      return sentMessage;
    } catch (error) {
      console.error('Error sending WhatsApp Business message:', error);
      throw error;
    }
  }

  getQRCode() {
    return this.qrCodeData;
  }

  isClientReady() {
    return this.isReady;
  }
  
  disconnect() {
    console.log('WhatsApp Business client disconnected manually');
    this.cleanup();
    
    if (this.io) {
      this.io.emit('whatsapp-business-disconnected');
    }
  }
  
  reconnect() {
    if (this.client) {
      this.disconnect();
    }
    
    // Wait a bit before reconnecting
    setTimeout(() => {
      this.initialize(this.io);
    }, 2000);
  }
  
  shouldSkipMessage(message) {
    // Filter out status updates (WhatsApp stories)
    if (message.from === 'status@broadcast') {
      return true;
    }
    
    // Filter out messages from status chat ID pattern
    if (message.from && message.from.includes('status@')) {
      return true;
    }
    
    // Filter out broadcast messages to status
    if (message.to === 'status@broadcast') {
      return true;
    }
    
    // Filter out system messages and announcements
    if (message.type === 'notification_template' || 
        message.type === 'system' ||
        message.type === 'payment') {
      return true;
    }
    
    // Filter out WhatsApp Business promotional messages
    if (message.body && message.body.includes('WhatsApp Business') && 
        (message.body.includes('automated') || message.body.includes('promotion'))) {
      return true;
    }
    
    // Filter out empty messages with only media metadata
    if (!message.body && message.type === 'chat' && !message.hasMedia) {
      return true;
    }
    
    // Filter messages from groups that look like status updates
    const chat = message.from;
    if (chat && chat.includes('@g.us')) {
      // This is a group message - we can implement group filtering if needed
      // For now, let group messages through
    }
    
    return false;
  }

  formatPhoneNumber(phoneNumber) {
    if (!phoneNumber) return phoneNumber;
    
    // Remove any @ suffixes (like @c.us)
    let cleanNumber = phoneNumber.replace(/@.*$/, '');
    
    // Italian numbers: convert from international format
    if (cleanNumber.startsWith('39') && cleanNumber.length === 12) {
      // From 390383640606 to +39 0383 640606
      return `+39 ${cleanNumber.substring(2)}`;
    }
    
    // Other international numbers: add + if missing
    if (cleanNumber.length > 10 && !cleanNumber.startsWith('+')) {
      return `+${cleanNumber}`;
    }
    
    return cleanNumber;
  }

  scheduleReconnection() {
    if (this.reconnectionTimeout) {
      clearTimeout(this.reconnectionTimeout);
    }
    
    this.retryCount = (this.retryCount || 0) + 1;
    const delay = Math.min(1000 * Math.pow(2, this.retryCount), 30000); // Max 30 secondi
    
    console.log(`Scheduling WhatsApp Business reconnection in ${delay}ms (attempt ${this.retryCount})`);
    
    this.reconnectionTimeout = setTimeout(() => {
      console.log('Attempting WhatsApp Business reconnection...');
      this.reconnect();
    }, delay);
  }

  setupHeartbeat() {
    // Heartbeat ogni 30 secondi per mantenere la connessione attiva
    this.heartbeatInterval = setInterval(async () => {
      if (this.isReady && this.client) {
        try {
          // Verifica lo stato della connessione
          await this.client.getState();
        } catch (error) {
          console.log('WhatsApp Business heartbeat failed, connection may be unstable');
          if (this.io) {
            this.io.emit('whatsapp-business-connection-unstable');
          }
        }
      }
    }, 30000);
  }

  cleanup() {
    if (this.reconnectionTimeout) {
      clearTimeout(this.reconnectionTimeout);
      this.reconnectionTimeout = null;
    }
    
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    
    if (this.client) {
      this.client.destroy();
      this.client = null;
    }
    
    this.isReady = false;
    this.qrCodeData = null;
    this.retryCount = 0;
  }
}

module.exports = new WhatsAppBusinessConnector();