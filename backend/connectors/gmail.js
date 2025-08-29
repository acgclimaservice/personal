const { google } = require('googleapis');
const messageService = require('../services/messageService');

class GmailConnector {
  constructor() {
    this.oauth2Client = null;
    this.gmail = null;
    this.contacts = null;
    this.isAuthenticated = false;
    this.io = null;
    this.contactsList = [];
  }

  initialize(io) {
    this.io = io;
    
    // Configure OAuth2 client
    this.oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/google/callback'
    );

    // Set up Gmail API
    this.gmail = google.gmail({ version: 'v1', auth: this.oauth2Client });
    
    // Set up People API for contacts
    this.contacts = google.people({ version: 'v1', auth: this.oauth2Client });
    
    console.log('Gmail connector initialized');
  }

  getAuthUrl() {
    const scopes = [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/contacts.readonly'
    ];

    const authUrl = this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
    });

    return authUrl;
  }

  async authenticate(code) {
    try {
      const { tokens } = await this.oauth2Client.getToken(code);
      this.oauth2Client.setCredentials(tokens);
      this.isAuthenticated = true;

      // Load contacts after authentication
      await this.loadContacts();
      
      if (this.io) {
        this.io.emit('gmail-authenticated', { 
          success: true, 
          contactsCount: this.contactsList.length 
        });
      }

      return { success: true, tokens };
    } catch (error) {
      console.error('Gmail authentication failed:', error);
      throw error;
    }
  }

  async loadContacts() {
    if (!this.isAuthenticated) {
      throw new Error('Not authenticated with Google');
    }

    try {
      const response = await this.contacts.people.connections.list({
        resourceName: 'people/me',
        personFields: 'names,emailAddresses,phoneNumbers',
        pageSize: 1000,
      });

      this.contactsList = response.data.connections || [];
      
      console.log(`Loaded ${this.contactsList.length} contacts from Google`);
      
      return this.contactsList.map(contact => ({
        id: contact.resourceName,
        name: contact.names?.[0]?.displayName || 'Unknown',
        email: contact.emailAddresses?.[0]?.value,
        phone: contact.phoneNumbers?.[0]?.value,
        source: 'google'
      }));
    } catch (error) {
      console.error('Error loading contacts:', error);
      throw error;
    }
  }

  async getEmails(maxResults = 50) {
    if (!this.isAuthenticated) {
      throw new Error('Not authenticated with Gmail');
    }

    try {
      const response = await this.gmail.users.messages.list({
        userId: 'me',
        maxResults,
        q: 'in:inbox'
      });

      const messageIds = response.data.messages || [];
      const emails = [];

      for (const message of messageIds.slice(0, 10)) { // Limit to first 10 for demo
        try {
          const emailData = await this.gmail.users.messages.get({
            userId: 'me',
            id: message.id,
            format: 'full'
          });

          const headers = emailData.data.payload.headers;
          const subject = headers.find(h => h.name === 'Subject')?.value || '';
          const from = headers.find(h => h.name === 'From')?.value || '';
          const date = headers.find(h => h.name === 'Date')?.value || '';
          
          // Extract email body
          let body = '';
          if (emailData.data.payload.body?.data) {
            body = Buffer.from(emailData.data.payload.body.data, 'base64').toString();
          } else if (emailData.data.payload.parts) {
            for (const part of emailData.data.payload.parts) {
              if (part.mimeType === 'text/plain' && part.body?.data) {
                body = Buffer.from(part.body.data, 'base64').toString();
                break;
              }
            }
          }

          emails.push({
            id: message.id,
            platform: 'gmail',
            from: this.extractEmail(from),
            fromName: this.extractName(from),
            subject,
            content: body,
            timestamp: new Date(date),
            type: 'received',
            isRead: !emailData.data.labelIds?.includes('UNREAD')
          });
        } catch (error) {
          console.error(`Error fetching email ${message.id}:`, error);
        }
      }

      return emails;
    } catch (error) {
      console.error('Error fetching emails:', error);
      throw error;
    }
  }

  async sendEmail(to, subject, body) {
    if (!this.isAuthenticated) {
      throw new Error('Not authenticated with Gmail');
    }

    try {
      const email = [
        'Content-Type: text/html; charset="UTF-8"\n',
        'MIME-Version: 1.0\n',
        `To: ${to}\n`,
        `Subject: ${subject}\n\n`,
        body
      ].join('');

      const encodedEmail = Buffer.from(email)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

      const result = await this.gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: encodedEmail,
        },
      });

      return result;
    } catch (error) {
      console.error('Error sending email:', error);
      throw error;
    }
  }

  getContacts() {
    return this.contactsList.map(contact => ({
      id: contact.resourceName,
      name: contact.names?.[0]?.displayName || 'Unknown',
      email: contact.emailAddresses?.[0]?.value,
      phone: contact.phoneNumbers?.[0]?.value,
      source: 'google'
    }));
  }

  extractEmail(fromField) {
    const match = fromField.match(/<(.+?)>/);
    return match ? match[1] : fromField;
  }

  extractName(fromField) {
    const match = fromField.match(/^(.+?)\s*</);
    return match ? match[1].replace(/"/g, '').trim() : this.extractEmail(fromField);
  }

  isConnected() {
    return this.isAuthenticated;
  }

  disconnect() {
    this.oauth2Client.setCredentials({});
    this.isAuthenticated = false;
    this.contactsList = [];
    
    if (this.io) {
      this.io.emit('gmail-disconnected');
    }
    
    console.log('Gmail disconnected');
  }
}

module.exports = new GmailConnector();