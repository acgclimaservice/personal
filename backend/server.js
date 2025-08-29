const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const http = require('http');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const whatsappConnector = require('./connectors/whatsapp');
const whatsappBusinessConnector = require('./connectors/whatsappBusiness');
const outlookConnector = require('./connectors/outlook');
const gmailConnector = require('./connectors/gmail');
const teamsConnector = require('./connectors/teams');
const TrelloConnector = require('./connectors/trello');
const truecallerConnector = require('./connectors/truecaller');
const messageService = require('./services/messageService');
const dbService = require('./services/dbService');
const agentManager = require('./agents/agentManager');
const aiService = require('./services/aiService');
const conversationService = require('./services/conversationService');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

dbService.initDatabase();
conversationService.initializeDatabase();

// Initialize connectors
const trelloConnector = new TrelloConnector(io);
truecallerConnector.initialize(io);

app.get('/api/messages', async (req, res) => {
  try {
    const messages = await messageService.getAllMessages();
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/messages/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await messageService.deleteMessage(id);
    
    if (result > 0) {
      res.json({ success: true, message: 'Messaggio cancellato' });
    } else {
      res.status(404).json({ error: 'Messaggio non trovato' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/messages', async (req, res) => {
  try {
    const result = await messageService.deleteAllMessages();
    res.json({ success: true, message: `${result} messaggi cancellati` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/send-message', async (req, res) => {
  try {
    const { platform, to, message } = req.body;
    let result;
    
    if (platform === 'whatsapp') {
      result = await whatsappConnector.sendMessage(to, message);
    } else if (platform === 'whatsapp-business') {
      result = await whatsappBusinessConnector.sendMessage(to, message);
    } else if (platform === 'outlook') {
      throw new Error('Outlook not configured - Azure credentials needed');
    } else if (platform === 'gmail') {
      result = await gmailConnector.sendEmail(to, subject || 'No Subject', message);
    }
    
    res.json({ success: true, result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/whatsapp/qr', (req, res) => {
  try {
    const qrCode = whatsappConnector.getQRCode();
    if (qrCode) {
      res.json({ qr: qrCode });
    } else {
      // Force regenerate QR code
      whatsappConnector.reconnect();
      res.json({ message: 'Generating new QR code...' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/whatsapp/disconnect', (req, res) => {
  try {
    whatsappConnector.disconnect();
    res.json({ success: true, message: 'WhatsApp disconnected' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/whatsapp/status', (req, res) => {
  try {
    const isReady = whatsappConnector.isClientReady();
    res.json({ 
      connected: isReady,
      status: isReady ? 'connected' : 'disconnected'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// WhatsApp Business endpoints
app.get('/api/whatsapp-business/qr', (req, res) => {
  try {
    const qrCode = whatsappBusinessConnector.getQRCode();
    if (qrCode) {
      res.json({ qr: qrCode });
    } else {
      // Force regenerate QR code
      whatsappBusinessConnector.reconnect();
      res.json({ message: 'Generating new QR code...' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/whatsapp-business/disconnect', (req, res) => {
  try {
    whatsappBusinessConnector.disconnect();
    res.json({ success: true, message: 'WhatsApp Business disconnected' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/whatsapp-business/status', (req, res) => {
  try {
    const isReady = whatsappBusinessConnector.isClientReady();
    res.json({ 
      connected: isReady,
      status: isReady ? 'connected' : 'disconnected'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Agent Management API
app.get('/api/agents', (req, res) => {
  try {
    const agents = agentManager.getAllAgents();
    res.json(agents);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/agents/:name/enable', (req, res) => {
  try {
    const result = agentManager.enableAgent(req.params.name);
    res.json({ success: result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/agents/:name/disable', (req, res) => {
  try {
    const result = agentManager.disableAgent(req.params.name);
    res.json({ success: result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/agents/:name/logs', (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const logs = agentManager.getAgentLogs(req.params.name, limit);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/agents/stats', (req, res) => {
  try {
    const stats = agentManager.getAllStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/agents/health', async (req, res) => {
  try {
    const health = await agentManager.healthCheck();
    res.json(health);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/agents/process-message', async (req, res) => {
  try {
    const { messageId, force = false } = req.body;
    
    if (!messageId) {
      return res.status(400).json({ error: 'MessageId è richiesto' });
    }
    
    // Get message from database
    const message = await messageService.getMessageById(messageId);
    if (!message) {
      return res.status(404).json({ error: 'Messaggio non trovato' });
    }
    
    console.log(`🔄 Manual agent processing requested for message ${messageId}`);
    
    // Process message through agents
    const agentResults = await agentManager.processMessage(message, io);
    
    // Update message with agent results
    await messageService.updateMessageAgentResults(messageId, agentResults);
    
    res.json({
      success: true,
      messageId: messageId,
      agentResults: agentResults
    });
    
  } catch (error) {
    console.error('Error in manual agent processing:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// AI Services Status API
app.get('/api/ai/status', (req, res) => {
  try {
    const status = {
      claude: {
        available: aiService.isClaudeAvailable(),
        status: aiService.isClaudeAvailable() ? 'connected' : 'disconnected',
        service: 'Anthropic Claude'
      },
      gemini: {
        available: aiService.isGeminiAvailable(),
        status: aiService.isGeminiAvailable() ? 'connected' : 'disconnected',
        service: 'Google Gemini'
      }
    };
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Conversations API
app.get('/api/conversations', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const conversations = await conversationService.getConversations(limit);
    res.json(conversations);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/conversations/:conversationId/messages', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const messages = await conversationService.getConversationMessages(conversationId);
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/conversations/:conversationId/title', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { title } = req.body;
    
    if (!title) {
      return res.status(400).json({ error: 'Titolo richiesto' });
    }
    
    const updated = await conversationService.updateConversationTitle(conversationId, title);
    
    if (updated) {
      res.json({ success: true, message: 'Titolo aggiornato' });
    } else {
      res.status(404).json({ error: 'Conversazione non trovata' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/conversations/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const deleted = await conversationService.deleteConversation(conversationId);
    
    if (deleted) {
      res.json({ success: true, message: 'Conversazione eliminata' });
    } else {
      res.status(404).json({ error: 'Conversazione non trovata' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Reply Suggestions API
app.get('/api/messages/:messageId/suggestions', async (req, res) => {
  try {
    const { messageId } = req.params;
    const message = await messageService.getMessage(messageId);
    
    if (!message) {
      return res.status(404).json({ error: 'Messaggio non trovato' });
    }
    
    // Get cached agent results or process message
    const agentResults = message.agentResults || await agentManager.processMessage(message);
    
    // Get suggestions from ReplySuggestion agent
    const suggestions = agentResults?.ReplySuggestion?.suggestions || [];
    
    res.json({
      messageId,
      suggestions,
      method: agentResults?.ReplySuggestion?.method || 'none',
      confidence: agentResults?.ReplySuggestion?.confidence || 0
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send Reply API (for when user selects a suggestion)
app.post('/api/messages/:messageId/reply', async (req, res) => {
  try {
    const { messageId } = req.params;
    const { text, platform } = req.body;
    
    if (!text) {
      return res.status(400).json({ error: 'Testo della risposta richiesto' });
    }
    
    const message = await messageService.getMessage(messageId);
    if (!message) {
      return res.status(404).json({ error: 'Messaggio non trovato' });
    }
    
    let result;
    
    if (platform === 'whatsapp' || message.platform === 'whatsapp') {
      // Send via WhatsApp
      result = await whatsappConnector.sendMessage(message.from, text);
    } else if (platform === 'whatsapp-business' || message.platform === 'whatsapp-business') {
      // Send via WhatsApp Business
      result = await whatsappBusinessConnector.sendMessage(message.from, text);
    } else if (platform === 'outlook' || message.platform === 'outlook') {
      // Send via Outlook (when implemented)
      throw new Error('Outlook replies not yet implemented');
    } else {
      throw new Error('Piattaforma non supportata');
    }
    
    res.json({ 
      success: true, 
      message: 'Risposta inviata',
      result 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Forward Message API
app.post('/api/messages/:messageId/forward', async (req, res) => {
  try {
    const { messageId } = req.params;
    const { service, recipient, additionalMessage } = req.body;
    
    if (!service || !recipient) {
      return res.status(400).json({ error: 'Servizio e destinatario richiesti' });
    }
    
    const message = await messageService.getMessage(messageId);
    if (!message) {
      return res.status(404).json({ error: 'Messaggio non trovato' });
    }
    
    // Prepare forward content
    let forwardContent = '';
    
    // Add original message info
    const originalSender = message.fromName || message.from || 'Mittente sconosciuto';
    const originalDate = new Date(message.timestamp).toLocaleString('it-IT');
    
    forwardContent += `--- Messaggio inoltrato ---\n`;
    forwardContent += `Da: ${originalSender}\n`;
    forwardContent += `Data: ${originalDate}\n`;
    forwardContent += `Piattaforma: ${message.platform}\n`;
    
    if (message.subject) {
      forwardContent += `Oggetto: ${message.subject}\n`;
    }
    
    forwardContent += `\n${message.content || 'Nessun contenuto'}\n`;
    forwardContent += `--- Fine messaggio inoltrato ---`;
    
    // Add additional message if provided
    const finalContent = additionalMessage 
      ? `${additionalMessage}\n\n${forwardContent}`
      : forwardContent;
    
    let result;
    
    // Send via selected service
    switch (service) {
      case 'whatsapp':
        result = await whatsappConnector.sendMessage(recipient, finalContent);
        break;
      case 'whatsapp-business':
        result = await whatsappBusinessConnector.sendMessage(recipient, finalContent);
        break;
      case 'gmail':
        result = await gmailConnector.sendEmail(
          recipient,
          `Fwd: ${message.subject || 'Messaggio da ' + message.platform}`,
          finalContent
        );
        break;
      case 'teams':
        result = await teamsConnector.sendMessage(recipient, finalContent);
        break;
      case 'trello':
        const isUrgent = message.metadata?.category === 'URGENT' || finalContent.toLowerCase().includes('urgente');
        result = await trelloConnector.sendMessage(recipient, finalContent, isUrgent);
        break;
      default:
        throw new Error('Servizio non supportato');
    }
    
    res.json({ 
      success: true, 
      message: 'Messaggio inoltrato con successo',
      service,
      recipient,
      result 
    });
  } catch (error) {
    console.error('Forward error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Gmail API endpoints
app.get('/api/gmail/auth', (req, res) => {
  try {
    // Check if Gmail credentials are configured
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(500).json({ 
        error: 'Credenziali Gmail non configurate',
        details: 'Le credenziali OAuth2 di Google non sono state configurate nel file .env',
        action: 'Configura GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET'
      });
    }
    
    const authUrl = gmailConnector.getAuthUrl();
    res.redirect(authUrl);
  } catch (error) {
    console.error('Gmail auth error:', error);
    res.status(500).json({ 
      error: 'Errore configurazione Gmail',
      details: error.message,
      action: 'Verifica la configurazione delle credenziali OAuth2'
    });
  }
});

app.get('/auth/google/callback', async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) {
      return res.status(400).json({ error: 'Authorization code not provided' });
    }
    
    await gmailConnector.authenticate(code);
    res.redirect('/?gmail=connected');
  } catch (error) {
    console.error('Gmail callback error:', error);
    res.redirect('/?gmail=error');
  }
});

app.get('/api/gmail/contacts', async (req, res) => {
  try {
    const contacts = gmailConnector.getContacts();
    res.json(contacts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/gmail/status', (req, res) => {
  try {
    const connected = gmailConnector.isConnected();
    const hasCredentials = !!(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET);
    
    res.json({ 
      connected, 
      status: connected ? 'connected' : 'disconnected',
      hasCredentials,
      setupRequired: !hasCredentials,
      message: !hasCredentials ? 'Configurazione credenziali Gmail richiesta' : (connected ? 'Gmail connesso' : 'Gmail non autenticato')
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/gmail/disconnect', (req, res) => {
  try {
    gmailConnector.disconnect();
    res.json({ success: true, message: 'Gmail disconnected' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Teams API endpoints
app.get('/api/teams/status', (req, res) => {
  try {
    const connected = teamsConnector.isConnected();
    const hasCredentials = !!(process.env.AZURE_CLIENT_ID && process.env.AZURE_CLIENT_SECRET && process.env.AZURE_TENANT_ID);
    
    res.json({ 
      connected, 
      status: connected ? 'connected' : 'disconnected',
      hasCredentials,
      setupRequired: !hasCredentials,
      message: !hasCredentials ? 'Configurazione credenziali Azure richiesta' : (connected ? 'Teams connesso' : 'Teams non autenticato')
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/teams/connect', async (req, res) => {
  try {
    await teamsConnector.refreshToken();
    res.json({ success: true, message: 'Teams connesso con successo' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/teams/messages', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const messages = await teamsConnector.getTeamsMessages(limit);
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/teams/teams', async (req, res) => {
  try {
    const teams = await teamsConnector.getTeamsList();
    res.json(teams);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/teams/:teamId/channels', async (req, res) => {
  try {
    const { teamId } = req.params;
    const channels = await teamsConnector.getChannelsList(teamId);
    res.json(channels);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/teams/send', async (req, res) => {
  try {
    const { teamId, channelId, content } = req.body;
    
    if (!teamId || !channelId || !content) {
      return res.status(400).json({ error: 'teamId, channelId e content sono richiesti' });
    }
    
    const result = await teamsConnector.sendTeamsMessage(teamId, channelId, content);
    res.json({ success: true, result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/teams/disconnect', (req, res) => {
  try {
    teamsConnector.disconnect();
    res.json({ success: true, message: 'Teams disconnesso' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Trello API endpoints
app.get('/api/trello/status', async (req, res) => {
  try {
    const status = await trelloConnector.testConnection();
    res.json(status);
  } catch (error) {
    res.status(500).json({ connected: false, error: error.message });
  }
});

app.post('/api/trello/connect', async (req, res) => {
  try {
    const status = await trelloConnector.testConnection();
    if (status.connected) {
      trelloConnector.startPolling(5); // Avvia polling ogni 5 minuti
      res.json({ 
        success: true, 
        message: 'Connesso a Trello con successo',
        boardName: status.boardName 
      });
    } else {
      res.status(400).json({ 
        success: false, 
        error: status.error || 'Errore di connessione a Trello' 
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/trello/cards', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const cards = await trelloConnector.getCards(limit);
    res.json(cards);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/trello/send', async (req, res) => {
  try {
    const { recipient, content, isUrgent } = req.body;
    
    if (!content) {
      return res.status(400).json({ error: 'Content è richiesto' });
    }
    
    const result = await trelloConnector.sendMessage(recipient, content, isUrgent);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/trello/disconnect', (req, res) => {
  try {
    trelloConnector.disconnect();
    res.json({ success: true, message: 'Trello disconnesso' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Truecaller API endpoints
app.get('/api/truecaller/status', (req, res) => {
  try {
    const status = truecallerConnector.getStatus();
    res.json(status);
  } catch (error) {
    res.status(500).json({ connected: false, error: error.message });
  }
});

app.post('/api/truecaller/connect', async (req, res) => {
  try {
    const result = await truecallerConnector.connect();
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.delete('/api/truecaller/disconnect', async (req, res) => {
  try {
    const result = await truecallerConnector.disconnect();
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Webhook endpoint per ricevere eventi chiamate da sistemi esterni
app.post('/api/truecaller/webhook', async (req, res) => {
  try {
    await truecallerConnector.handleWebhookCall(req.body);
    res.json({ success: true, message: 'Webhook processato' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

io.on('connection', (socket) => {
  console.log('Client connected');
  
  socket.on('disconnect', () => {
    console.log('Client disconnected');
  });
  
  // Handle auto-reply requests from agents
  socket.on('auto-reply-request', async (data) => {
    try {
      const { originalMessage, reply, platform, to } = data;
      
      if (platform === 'whatsapp') {
        await whatsappConnector.sendMessage(to, reply.body);
      } else if (platform === 'whatsapp-business') {
        await whatsappBusinessConnector.sendMessage(to, reply.body);
      } else if (platform === 'outlook') {
        await outlookConnector.sendMessage(to, reply.subject, reply.body);
      }
      
      socket.emit('auto-reply-sent', {
        originalMessageId: originalMessage.id,
        success: true
      });
    } catch (error) {
      console.error('Auto-reply failed:', error);
      socket.emit('auto-reply-sent', {
        originalMessageId: data.originalMessage?.id,
        success: false,
        error: error.message
      });
    }
  });
});

// whatsappConnector.initialize(io); // Temporaneamente disabilitato per debug
whatsappBusinessConnector.initialize(io); // WhatsApp Business per numero 0383 640606
// gmailConnector.initialize(io); // Temporaneamente disabilitato per debug
// teamsConnector.initialize(io); // Temporaneamente disabilitato per debug
// outlookConnector.initialize(io); // Disabled until Azure credentials are configured

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});