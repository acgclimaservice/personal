const { Client } = require('@microsoft/microsoft-graph-client');
const { ConfidentialClientApplication } = require('@azure/msal-node');
const messageService = require('../services/messageService');
const agentManager = require('../agents/agentManager');

class OutlookConnector {
  constructor() {
    this.client = null;
    this.msalClient = null;
    this.accessToken = null;
    this.io = null;
    this.initialized = false;
  }

  initialize(io) {
    this.io = io;
    
    const msalConfig = {
      auth: {
        clientId: process.env.AZURE_CLIENT_ID,
        clientSecret: process.env.AZURE_CLIENT_SECRET,
        authority: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}`
      }
    };

    this.msalClient = new ConfidentialClientApplication(msalConfig);
    this.initialized = true;
    
    this.startMessagePolling();
  }

  async getAccessToken() {
    if (!this.msalClient) {
      throw new Error('MSAL client not initialized');
    }

    try {
      const clientCredentialRequest = {
        scopes: ['https://graph.microsoft.com/.default'],
      };

      const response = await this.msalClient.acquireTokenByClientCredential(clientCredentialRequest);
      this.accessToken = response.accessToken;
      
      this.client = Client.init({
        authProvider: (done) => {
          done(null, this.accessToken);
        }
      });

      return this.accessToken;
    } catch (error) {
      console.error('Error acquiring token:', error);
      throw error;
    }
  }

  async getMessages() {
    if (!this.client) {
      await this.getAccessToken();
    }

    try {
      const messages = await this.client
        .api('/me/messages')
        .top(50)
        .orderby('receivedDateTime desc')
        .get();

      return messages.value;
    } catch (error) {
      console.error('Error fetching Outlook messages:', error);
      throw error;
    }
  }

  async sendMessage(to, subject, body) {
    if (!this.client) {
      await this.getAccessToken();
    }

    try {
      const message = {
        subject: subject,
        body: {
          contentType: 'HTML',
          content: body
        },
        toRecipients: [{
          emailAddress: {
            address: to
          }
        }]
      };

      const sentMessage = await this.client
        .api('/me/sendMail')
        .post({
          message: message,
          saveToSentItems: true
        });

      const messageData = {
        platform: 'outlook',
        to: to,
        subject: subject,
        content: body,
        timestamp: new Date(),
        type: 'sent'
      };

      await messageService.saveMessage(messageData);
      return sentMessage;
    } catch (error) {
      console.error('Error sending Outlook message:', error);
      throw error;
    }
  }

  async startMessagePolling() {
    if (!this.initialized) return;

    try {
      await this.getAccessToken();
      const messages = await this.getMessages();
      
      for (const message of messages) {
        const messageData = {
          id: message.id,
          platform: 'outlook',
          from: message.from?.emailAddress?.address,
          fromName: message.from?.emailAddress?.name,
          subject: message.subject,
          content: message.body?.content || '',
          timestamp: new Date(message.receivedDateTime),
          type: 'received',
          isRead: message.isRead
        };

        const exists = await messageService.messageExists(message.id);
        if (!exists) {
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
        }
      }
    } catch (error) {
      console.error('Error polling Outlook messages:', error);
    }

    setTimeout(() => this.startMessagePolling(), 30000);
  }
}

module.exports = new OutlookConnector();