const dbService = require('./dbService');
const conversationService = require('./conversationService');

class MessageService {
  async saveMessage(messageData) {
    try {
      const result = await dbService.saveMessage(messageData);
      
      // Process message for conversation grouping
      try {
        const conversationId = await conversationService.processMessage(messageData);
        messageData.conversationId = conversationId;
      } catch (convError) {
        console.error('Error processing conversation:', convError);
      }
      
      if (messageData.from && messageData.fromName) {
        await dbService.saveContact({
          platform: messageData.platform,
          contactId: messageData.from,
          name: messageData.fromName,
          phone: messageData.platform === 'whatsapp' ? messageData.from : null,
          email: messageData.platform === 'outlook' ? messageData.from : null
        });
      }

      return result;
    } catch (error) {
      console.error('Error saving message:', error);
      throw error;
    }
  }

  async getAllMessages(limit = 100) {
    try {
      return await dbService.getAllMessages(limit);
    } catch (error) {
      console.error('Error getting all messages:', error);
      throw error;
    }
  }

  async getMessagesByPlatform(platform, limit = 100) {
    try {
      return await dbService.getMessagesByPlatform(platform, limit);
    } catch (error) {
      console.error('Error getting messages by platform:', error);
      throw error;
    }
  }

  async getMessage(messageId) {
    try {
      return await dbService.getMessage(messageId);
    } catch (error) {
      console.error('Error getting message by ID:', error);
      throw error;
    }
  }

  async messageExists(messageId) {
    try {
      return await dbService.messageExists(messageId);
    } catch (error) {
      console.error('Error checking if message exists:', error);
      throw error;
    }
  }

  async markAsRead(messageId) {
    try {
      return await dbService.markAsRead(messageId);
    } catch (error) {
      console.error('Error marking message as read:', error);
      throw error;
    }
  }

  async deleteMessage(messageId) {
    try {
      return await dbService.deleteMessage(messageId);
    } catch (error) {
      console.error('Error deleting message:', error);
      throw error;
    }
  }

  async deleteAllMessages() {
    try {
      return await dbService.deleteAllMessages();
    } catch (error) {
      console.error('Error deleting all messages:', error);
      throw error;
    }
  }

  formatMessage(messageData) {
    return {
      id: messageData.id,
      platform: messageData.platform,
      sender: messageData.sender || messageData.from,
      senderName: messageData.sender_name || messageData.fromName,
      recipient: messageData.recipient || messageData.to,
      subject: messageData.subject,
      content: messageData.content,
      timestamp: messageData.timestamp,
      type: messageData.type,
      isRead: messageData.is_read || messageData.isRead || false
    };
  }

  async getFormattedMessages(limit = 100) {
    try {
      const messages = await this.getAllMessages(limit);
      return messages.map(msg => this.formatMessage(msg));
    } catch (error) {
      console.error('Error getting formatted messages:', error);
      throw error;
    }
  }

  async getMessageById(messageId) {
    return new Promise((resolve, reject) => {
      const query = 'SELECT * FROM messages WHERE id = ?';
      
      dbService.db.get(query, [messageId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  async updateMessageAgentResults(messageId, agentResults) {
    return new Promise((resolve, reject) => {
      const query = 'UPDATE messages SET agent_results = ? WHERE id = ?';
      const agentResultsJson = JSON.stringify(agentResults);
      
      dbService.db.run(query, [agentResultsJson, messageId], function(err) {
        if (err) {
          reject(err);
        } else {
          console.log(`Updated agent results for message ${messageId}`);
          resolve(this.changes);
        }
      });
    });
  }
}

module.exports = new MessageService();