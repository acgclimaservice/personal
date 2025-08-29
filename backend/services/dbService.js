const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class DatabaseService {
  constructor() {
    this.db = null;
  }

  initDatabase() {
    const dbPath = path.join(__dirname, '..', '..', 'data', 'messages.db');
    
    this.db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        console.error('Error opening database:', err.message);
      } else {
        console.log('Connected to SQLite database');
        this.createTables();
      }
    });
  }

  createTables() {
    const createMessagesTable = `
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        platform TEXT NOT NULL,
        sender TEXT,
        sender_name TEXT,
        recipient TEXT,
        subject TEXT,
        content TEXT,
        timestamp DATETIME,
        type TEXT,
        is_read BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    const createContactsTable = `
      CREATE TABLE IF NOT EXISTS contacts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        platform TEXT NOT NULL,
        contact_id TEXT,
        name TEXT,
        phone TEXT,
        email TEXT,
        last_contact DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(platform, contact_id)
      )
    `;

    this.db.run(createMessagesTable, (err) => {
      if (err) {
        console.error('Error creating messages table:', err.message);
      } else {
        console.log('Messages table ready');
      }
    });

    this.db.run(createContactsTable, (err) => {
      if (err) {
        console.error('Error creating contacts table:', err.message);
      } else {
        console.log('Contacts table ready');
      }
    });
  }

  async saveMessage(messageData) {
    return new Promise((resolve, reject) => {
      const {
        id,
        platform,
        from,
        fromName,
        to,
        subject,
        content,
        timestamp,
        type
      } = messageData;

      const query = `
        INSERT OR REPLACE INTO messages 
        (id, platform, sender, sender_name, recipient, subject, content, timestamp, type)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      this.db.run(query, [
        id || `${platform}-${Date.now()}`,
        platform,
        from,
        fromName,
        to,
        subject,
        content,
        timestamp,
        type
      ], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });
  }

  async getAllMessages(limit = 100) {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT * FROM messages 
        ORDER BY timestamp DESC 
        LIMIT ?
      `;

      this.db.all(query, [limit], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  async getMessagesByPlatform(platform, limit = 100) {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT * FROM messages 
        WHERE platform = ?
        ORDER BY timestamp DESC 
        LIMIT ?
      `;

      this.db.all(query, [platform, limit], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  async getMessage(messageId) {
    return new Promise((resolve, reject) => {
      const query = 'SELECT * FROM messages WHERE id = ?';
      
      this.db.get(query, [messageId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  async messageExists(messageId) {
    return new Promise((resolve, reject) => {
      const query = 'SELECT id FROM messages WHERE id = ?';
      
      this.db.get(query, [messageId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(!!row);
        }
      });
    });
  }

  async markAsRead(messageId) {
    return new Promise((resolve, reject) => {
      const query = 'UPDATE messages SET is_read = 1 WHERE id = ?';
      
      this.db.run(query, [messageId], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.changes);
        }
      });
    });
  }

  async deleteMessage(messageId) {
    return new Promise((resolve, reject) => {
      const query = 'DELETE FROM messages WHERE id = ?';
      
      this.db.run(query, [messageId], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.changes);
        }
      });
    });
  }

  async deleteAllMessages() {
    return new Promise((resolve, reject) => {
      const query = 'DELETE FROM messages';
      
      this.db.run(query, [], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.changes);
        }
      });
    });
  }

  async saveContact(contactData) {
    return new Promise((resolve, reject) => {
      const {
        platform,
        contactId,
        name,
        phone,
        email
      } = contactData;

      const query = `
        INSERT OR REPLACE INTO contacts 
        (platform, contact_id, name, phone, email, last_contact)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `;

      this.db.run(query, [platform, contactId, name, phone, email], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });
  }

  close() {
    if (this.db) {
      this.db.close((err) => {
        if (err) {
          console.error('Error closing database:', err.message);
        } else {
          console.log('Database connection closed');
        }
      });
    }
  }
}

module.exports = new DatabaseService();