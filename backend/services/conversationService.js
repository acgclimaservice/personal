const dbService = require('./dbService');
const messageService = require('./messageService');

class ConversationService {
  constructor() {
    this.conversationTimeout = 2 * 60 * 1000; // 2 minutes in milliseconds
    this.conversations = new Map(); // In-memory conversation tracking
  }

  async initializeDatabase() {
    // Create conversations table if it doesn't exist
    const createConversationsTable = `
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        platform TEXT NOT NULL,
        participant TEXT NOT NULL,
        participant_name TEXT,
        title TEXT,
        last_message_time DATETIME,
        message_count INTEGER DEFAULT 1,
        is_group BOOLEAN DEFAULT FALSE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    const createConversationMessagesTable = `
      CREATE TABLE IF NOT EXISTS conversation_messages (
        conversation_id TEXT,
        message_id TEXT,
        sequence_number INTEGER,
        FOREIGN KEY(conversation_id) REFERENCES conversations(id),
        FOREIGN KEY(message_id) REFERENCES messages(id),
        PRIMARY KEY(conversation_id, message_id)
      )
    `;

    return new Promise((resolve, reject) => {
      dbService.db.serialize(() => {
        dbService.db.run(createConversationsTable, (err) => {
          if (err) {
            console.error('Error creating conversations table:', err);
            reject(err);
          }
        });
        
        dbService.db.run(createConversationMessagesTable, (err) => {
          if (err) {
            console.error('Error creating conversation_messages table:', err);
            reject(err);
          } else {
            console.log('Conversation tables ready');
            resolve();
          }
        });
      });
    });
  }

  async processMessage(messageData) {
    try {
      const conversationId = await this.findOrCreateConversation(messageData);
      await this.addMessageToConversation(conversationId, messageData);
      return conversationId;
    } catch (error) {
      console.error('Error processing message for conversation:', error);
      throw error;
    }
  }

  async findOrCreateConversation(messageData) {
    const participant = messageData.fromMe ? messageData.to : messageData.from;
    const platform = messageData.platform;
    const currentTime = new Date(messageData.timestamp);
    
    // Generate conversation key
    const conversationKey = `${platform}:${participant}`;
    
    // Check if we have an active conversation in memory
    if (this.conversations.has(conversationKey)) {
      const conversation = this.conversations.get(conversationKey);
      const timeDiff = currentTime.getTime() - new Date(conversation.lastMessageTime).getTime();
      
      if (timeDiff <= this.conversationTimeout) {
        // Continue existing conversation
        await this.updateConversationTime(conversation.id, currentTime);
        return conversation.id;
      } else {
        // Timeout reached, create new conversation
        this.conversations.delete(conversationKey);
      }
    }
    
    // Search database for recent conversation
    const existingConversation = await this.findRecentConversation(platform, participant, currentTime);
    
    if (existingConversation) {
      // Update memory cache
      this.conversations.set(conversationKey, {
        id: existingConversation.id,
        lastMessageTime: currentTime
      });
      
      await this.updateConversationTime(existingConversation.id, currentTime);
      return existingConversation.id;
    }
    
    // Create new conversation
    const conversationId = await this.createNewConversation(messageData, participant, currentTime);
    
    // Cache in memory
    this.conversations.set(conversationKey, {
      id: conversationId,
      lastMessageTime: currentTime
    });
    
    return conversationId;
  }

  async findRecentConversation(platform, participant, currentTime) {
    const timeThreshold = new Date(currentTime.getTime() - this.conversationTimeout);
    
    return new Promise((resolve, reject) => {
      const query = `
        SELECT id, last_message_time 
        FROM conversations 
        WHERE platform = ? AND participant = ? AND last_message_time > ?
        ORDER BY last_message_time DESC
        LIMIT 1
      `;
      
      dbService.db.get(query, [platform, participant, timeThreshold.toISOString()], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  async createNewConversation(messageData, participant, currentTime) {
    const conversationId = this.generateConversationId(messageData.platform, participant, currentTime);
    const title = this.generateConversationTitle(messageData);
    
    return new Promise((resolve, reject) => {
      const query = `
        INSERT INTO conversations (id, platform, participant, participant_name, title, last_message_time, message_count)
        VALUES (?, ?, ?, ?, ?, ?, 1)
      `;
      
      const params = [
        conversationId,
        messageData.platform,
        participant,
        messageData.fromName || messageData.toName,
        title,
        currentTime.toISOString()
      ];
      
      dbService.db.run(query, params, function(err) {
        if (err) {
          reject(err);
        } else {
          console.log(`Created new conversation: ${conversationId}`);
          resolve(conversationId);
        }
      });
    });
  }

  async updateConversationTime(conversationId, currentTime) {
    return new Promise((resolve, reject) => {
      const query = `
        UPDATE conversations 
        SET last_message_time = ?, message_count = message_count + 1
        WHERE id = ?
      `;
      
      dbService.db.run(query, [currentTime.toISOString(), conversationId], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.changes);
        }
      });
    });
  }

  async addMessageToConversation(conversationId, messageData) {
    return new Promise((resolve, reject) => {
      const query = `
        INSERT OR REPLACE INTO conversation_messages (conversation_id, message_id, sequence_number)
        VALUES (?, ?, (SELECT COALESCE(MAX(sequence_number), 0) + 1 FROM conversation_messages WHERE conversation_id = ?))
      `;
      
      dbService.db.run(query, [conversationId, messageData.id, conversationId], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });
  }

  generateConversationId(platform, participant, timestamp) {
    const date = timestamp.toISOString().split('T')[0];
    const hour = timestamp.getHours().toString().padStart(2, '0');
    return `${platform}_${participant.replace(/[^\w]/g, '_')}_${date}_${hour}`;
  }

  generateConversationTitle(messageData) {
    const platform = messageData.platform.charAt(0).toUpperCase() + messageData.platform.slice(1);
    const name = messageData.fromName || messageData.toName || 'Contatto';
    const time = new Date(messageData.timestamp).toLocaleTimeString('it-IT', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
    
    return `${platform} con ${name} - ${time}`;
  }

  async getConversations(limit = 50) {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT c.*, COUNT(cm.message_id) as actual_message_count
        FROM conversations c
        LEFT JOIN conversation_messages cm ON c.id = cm.conversation_id
        GROUP BY c.id
        ORDER BY c.last_message_time DESC
        LIMIT ?
      `;
      
      dbService.db.all(query, [limit], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  async getConversationMessages(conversationId) {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT m.*, cm.sequence_number
        FROM messages m
        JOIN conversation_messages cm ON m.id = cm.message_id
        WHERE cm.conversation_id = ?
        ORDER BY cm.sequence_number ASC
      `;
      
      dbService.db.all(query, [conversationId], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  async updateConversationTitle(conversationId, newTitle) {
    return new Promise((resolve, reject) => {
      const query = 'UPDATE conversations SET title = ? WHERE id = ?';
      
      dbService.db.run(query, [newTitle, conversationId], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.changes > 0);
        }
      });
    });
  }

  async deleteConversation(conversationId) {
    return new Promise((resolve, reject) => {
      dbService.db.serialize(() => {
        // Delete conversation messages
        dbService.db.run('DELETE FROM conversation_messages WHERE conversation_id = ?', [conversationId]);
        
        // Delete conversation
        dbService.db.run('DELETE FROM conversations WHERE id = ?', [conversationId], function(err) {
          if (err) {
            reject(err);
          } else {
            resolve(this.changes > 0);
          }
        });
      });
    });
  }

  // Get conversation context for AI analysis
  async getConversationContext(messageData, contextSize = 5) {
    try {
      const participant = messageData.fromMe ? messageData.to : messageData.from;
      
      // Get recent messages from the same participant
      const query = `
        SELECT * FROM messages 
        WHERE platform = ? 
        AND (
          (from_name = ? OR from_name = ?) 
          OR (sender = ? OR sender = ?)
          OR ([from] = ? OR [from] = ?)
        )
        AND timestamp < ?
        ORDER BY timestamp DESC 
        LIMIT ?
      `;
      
      const params = [
        messageData.platform,
        messageData.fromName, messageData.fromName,
        messageData.fromName, messageData.fromName,
        participant, participant,
        messageData.timestamp,
        contextSize
      ];
      
      return new Promise((resolve, reject) => {
        dbService.db.all(query, params, (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows.reverse()); // Reverse to get chronological order
          }
        });
      });
    } catch (error) {
      console.error('Error getting conversation context:', error);
      return [];
    }
  }

  // Cleanup old conversations periodically
  async cleanupOldConversations(daysOld = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);
    
    return new Promise((resolve, reject) => {
      const query = 'DELETE FROM conversations WHERE last_message_time < ?';
      
      dbService.db.run(query, [cutoffDate.toISOString()], function(err) {
        if (err) {
          reject(err);
        } else {
          console.log(`Cleaned up ${this.changes} old conversations`);
          resolve(this.changes);
        }
      });
    });
  }
}

module.exports = new ConversationService();