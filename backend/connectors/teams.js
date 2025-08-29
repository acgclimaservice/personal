const { Client } = require('@microsoft/microsoft-graph-client');
const { AuthenticationProvider } = require('@microsoft/microsoft-graph-client');
const messageService = require('../services/messageService');

class TeamsConnector {
  constructor() {
    this.client = null;
    this.isAuthenticated = false;
    this.io = null;
    this.authProvider = null;
    this.accessToken = null;
  }

  initialize(io) {
    this.io = io;
    
    if (process.env.AZURE_CLIENT_ID && process.env.AZURE_CLIENT_SECRET && process.env.AZURE_TENANT_ID) {
      this.setupAuthProvider();
      console.log('Teams connector inizializzato');
    } else {
      console.log('Teams connector: credenziali Azure mancanti');
    }
  }

  setupAuthProvider() {
    // Custom auth provider per Microsoft Graph
    this.authProvider = {
      getAccessToken: async () => {
        if (!this.accessToken || this.isTokenExpired()) {
          await this.refreshToken();
        }
        return this.accessToken;
      }
    };

    this.client = Client.initWithMiddleware({
      authProvider: this.authProvider
    });
  }

  async refreshToken() {
    try {
      const tokenEndpoint = `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}/oauth2/v2.0/token`;
      
      const response = await fetch(tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
          client_id: process.env.AZURE_CLIENT_ID,
          client_secret: process.env.AZURE_CLIENT_SECRET,
          scope: 'https://graph.microsoft.com/.default',
          grant_type: 'client_credentials'
        })
      });

      if (!response.ok) {
        throw new Error(`Token request failed: ${response.statusText}`);
      }

      const data = await response.json();
      this.accessToken = data.access_token;
      this.tokenExpiryTime = Date.now() + (data.expires_in * 1000);
      this.isAuthenticated = true;
      
      console.log('Teams: Token acquisito con successo');
    } catch (error) {
      console.error('Teams: Errore nell\'acquisizione del token:', error);
      this.isAuthenticated = false;
      throw error;
    }
  }

  isTokenExpired() {
    return !this.tokenExpiryTime || Date.now() > (this.tokenExpiryTime - 60000); // 1 min buffer
  }

  async getTeamsMessages(limit = 50) {
    if (!this.isAuthenticated) {
      await this.refreshToken();
    }

    try {
      // Get user's joined teams
      const teamsResponse = await this.client.api('/me/joinedTeams').get();
      const teams = teamsResponse.value || [];
      
      const allMessages = [];

      for (const team of teams.slice(0, 5)) { // Limit to first 5 teams
        try {
          // Get channels for this team
          const channelsResponse = await this.client
            .api(`/teams/${team.id}/channels`)
            .get();
          
          const channels = channelsResponse.value || [];

          for (const channel of channels.slice(0, 3)) { // Limit to first 3 channels per team
            try {
              // Get messages from this channel
              const messagesResponse = await this.client
                .api(`/teams/${team.id}/channels/${channel.id}/messages`)
                .top(limit)
                .orderby('lastModifiedDateTime desc')
                .get();

              const messages = messagesResponse.value || [];

              for (const message of messages) {
                const messageData = await this.formatTeamsMessage(message, team, channel);
                allMessages.push(messageData);
                
                // Save to database
                await messageService.saveMessage(messageData);
              }
            } catch (channelError) {
              console.log(`Teams: Errore nel canale ${channel.displayName}:`, channelError.message);
            }
          }
        } catch (teamError) {
          console.log(`Teams: Errore nel team ${team.displayName}:`, teamError.message);
        }
      }

      // Sort by date
      allMessages.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      
      console.log(`Teams: Recuperati ${allMessages.length} messaggi`);
      return allMessages;

    } catch (error) {
      console.error('Teams: Errore nel recupero messaggi:', error);
      throw error;
    }
  }

  async formatTeamsMessage(message, team, channel) {
    const sender = message.from?.user || message.from?.application || {};
    
    return {
      id: message.id,
      platform: 'teams',
      from: sender.userIdentityType === 'aadUser' ? sender.id : 'system',
      fromName: sender.displayName || 'Sistema Teams',
      to: null, // Teams messages are in channels
      subject: `${team.displayName} - ${channel.displayName}`,
      content: this.extractTextFromMessage(message),
      timestamp: new Date(message.lastModifiedDateTime || message.createdDateTime),
      type: message.messageType || 'message',
      metadata: {
        teamId: team.id,
        teamName: team.displayName,
        channelId: channel.id,
        channelName: channel.displayName,
        messageType: message.messageType,
        importance: message.importance || 'normal',
        mentions: message.mentions || [],
        attachments: message.attachments?.length || 0
      }
    };
  }

  extractTextFromMessage(message) {
    if (message.body?.content) {
      // Remove HTML tags and decode entities
      return message.body.content
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .trim();
    }
    
    return message.summary || 'Messaggio Teams';
  }

  async sendTeamsMessage(teamId, channelId, content) {
    if (!this.isAuthenticated) {
      await this.refreshToken();
    }

    try {
      const message = {
        body: {
          contentType: 'html',
          content: content
        }
      };

      const response = await this.client
        .api(`/teams/${teamId}/channels/${channelId}/messages`)
        .post(message);

      console.log('Teams: Messaggio inviato con successo');
      return response;
    } catch (error) {
      console.error('Teams: Errore nell\'invio messaggio:', error);
      throw error;
    }
  }

  async sendMessage(recipient, content) {
    if (!this.isAuthenticated) {
      await this.refreshToken();
    }

    try {
      // For forwarding, we'll send to the first available team/channel
      // In a real implementation, you'd want to parse the recipient or have a mapping
      const teams = await this.getTeamsList();
      if (teams.length === 0) {
        throw new Error('Nessun team disponibile per l\'invio');
      }
      
      const team = teams[0];
      const channels = await this.getChannelsList(team.id);
      if (channels.length === 0) {
        throw new Error('Nessun canale disponibile per l\'invio');
      }
      
      const channel = channels[0]; // Use first available channel
      
      const htmlContent = `<div><strong>Messaggio inoltrato per: ${recipient}</strong><br/><pre>${content}</pre></div>`;
      
      return await this.sendTeamsMessage(team.id, channel.id, htmlContent);
    } catch (error) {
      console.error('Teams: Errore nell\'invio messaggio generico:', error);
      throw error;
    }
  }

  async getTeamsList() {
    if (!this.isAuthenticated) {
      await this.refreshToken();
    }

    try {
      const response = await this.client.api('/me/joinedTeams').get();
      return response.value || [];
    } catch (error) {
      console.error('Teams: Errore nel recupero team:', error);
      return [];
    }
  }

  async getChannelsList(teamId) {
    if (!this.isAuthenticated) {
      await this.refreshToken();
    }

    try {
      const response = await this.client
        .api(`/teams/${teamId}/channels`)
        .get();
      return response.value || [];
    } catch (error) {
      console.error('Teams: Errore nel recupero canali:', error);
      return [];
    }
  }

  isConnected() {
    return this.isAuthenticated && !this.isTokenExpired();
  }

  disconnect() {
    this.accessToken = null;
    this.tokenExpiryTime = null;
    this.isAuthenticated = false;
    console.log('Teams: Disconnesso');
  }

  // Auto-fetch messages periodically
  startMessagePolling(intervalMinutes = 5) {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
    }

    this.pollingInterval = setInterval(async () => {
      try {
        const messages = await this.getTeamsMessages();
        
        if (this.io && messages.length > 0) {
          messages.forEach(message => {
            this.io.emit('new-message', message);
          });
        }
      } catch (error) {
        console.error('Teams polling error:', error);
      }
    }, intervalMinutes * 60 * 1000);

    console.log(`Teams: Polling avviato ogni ${intervalMinutes} minuti`);
  }

  stopMessagePolling() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
      console.log('Teams: Polling fermato');
    }
  }
}

module.exports = new TeamsConnector();