const fetch = require('node-fetch');

class TrelloConnector {
  constructor(io) {
    this.io = io;
    this.isAuthenticated = false;
    this.apiKey = process.env.TRELLO_API_KEY;
    this.token = process.env.TRELLO_TOKEN;
    this.boardId = '66c757ff386120ad8c3ffb9a'; // ID bacheca specificato
    this.urgentListId = '67a9a007f735572efc10af64'; // Lista "interventi urgenti"
    this.genericListId = '66c879eaafa6d5b800c8e307'; // Lista "generico"
    this.pollingInterval = null;
    
    // Verifica credenziali all'inizializzazione
    if (this.apiKey && this.token) {
      this.isAuthenticated = true;
      console.log('Trello: Credenziali configurate correttamente');
    } else {
      console.log('Trello: TRELLO_API_KEY e TRELLO_TOKEN non trovate - Trello disabilitato');
    }
  }

  async testConnection() {
    if (!this.isAuthenticated) {
      return { connected: false, error: 'Credenziali mancanti' };
    }

    try {
      const response = await fetch(
        `https://api.trello.com/1/boards/${this.boardId}?key=${this.apiKey}&token=${this.token}`
      );
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const board = await response.json();
      console.log(`Trello: Connesso alla bacheca "${board.name}"`);
      
      return { 
        connected: true, 
        boardName: board.name,
        boardId: this.boardId
      };
    } catch (error) {
      console.error('Trello: Errore di connessione:', error);
      return { connected: false, error: error.message };
    }
  }

  async getCards(limit = 50) {
    if (!this.isAuthenticated) {
      throw new Error('Trello non autenticato');
    }

    try {
      // Ottieni le card dalle liste urgenti e generiche
      const [urgentCards, genericCards] = await Promise.all([
        this.getCardsFromList(this.urgentListId),
        this.getCardsFromList(this.genericListId)
      ]);

      const allCards = [
        ...urgentCards.map(card => ({ ...card, priority: 'urgent' })),
        ...genericCards.map(card => ({ ...card, priority: 'normal' }))
      ];

      // Converti le card in formato messaggio
      const messages = allCards.slice(0, limit).map(card => this.cardToMessage(card));
      
      console.log(`Trello: Recuperate ${messages.length} card come messaggi`);
      return messages;
    } catch (error) {
      console.error('Trello: Errore nel recupero delle card:', error);
      throw error;
    }
  }

  async getCardsFromList(listId) {
    try {
      const response = await fetch(
        `https://api.trello.com/1/lists/${listId}/cards?key=${this.apiKey}&token=${this.token}&fields=id,name,desc,dateLastActivity,due,labels,members&members=true&member_fields=fullName`
      );

      if (!response.ok) {
        throw new Error(`Errore API Trello: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`Trello: Errore nel recupero card dalla lista ${listId}:`, error);
      return [];
    }
  }

  cardToMessage(card) {
    const isUrgent = card.priority === 'urgent';
    const labels = card.labels ? card.labels.map(l => l.name).join(', ') : '';
    const assignees = card.members ? card.members.map(m => m.fullName).join(', ') : '';
    
    // Determina la categoria in base alla priorità
    const category = isUrgent ? 'URGENTE' : 'PRIORITARIO';
    
    return {
      id: `trello_${card.id}`,
      platform: 'trello',
      content: card.desc || card.name,
      subject: card.name,
      from: 'Trello',
      fromName: 'Sistema Trello',
      to: assignees || 'Non assegnato',
      toName: assignees || 'Non assegnato',
      timestamp: new Date(card.dateLastActivity),
      type: 'received',
      fromMe: false,
      metadata: {
        cardId: card.id,
        boardId: this.boardId,
        listId: isUrgent ? this.urgentListId : this.genericListId,
        priority: card.priority,
        category: category,
        labels: labels,
        assignees: assignees,
        dueDate: card.due ? new Date(card.due) : null,
        urgentLevel: isUrgent ? 'alta' : 'media',
        trelloUrl: `https://trello.com/c/${card.id}`
      }
    };
  }

  async createCard(listId, name, description = '', assignees = []) {
    if (!this.isAuthenticated) {
      throw new Error('Trello non autenticato');
    }

    try {
      const body = {
        name: name,
        desc: description,
        pos: 'top' // Posizione in cima alla lista
      };

      const response = await fetch(
        `https://api.trello.com/1/lists/${listId}/cards?key=${this.apiKey}&token=${this.token}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body)
        }
      );

      if (!response.ok) {
        throw new Error(`Errore nella creazione card: ${response.status}`);
      }

      const newCard = await response.json();
      console.log(`Trello: Creata nuova card "${name}" con ID ${newCard.id}`);
      
      return newCard;
    } catch (error) {
      console.error('Trello: Errore nella creazione della card:', error);
      throw error;
    }
  }

  async sendMessage(recipient, content, isUrgent = false) {
    // Per Trello, "inviare un messaggio" significa creare una nuova card
    const listId = isUrgent ? this.urgentListId : this.genericListId;
    const cardName = `Nuovo Task - ${new Date().toLocaleDateString('it-IT')}`;
    
    try {
      const card = await this.createCard(listId, cardName, content);
      
      // Emetti evento per notificare la nuova card
      if (this.io) {
        const message = this.cardToMessage({
          ...card,
          priority: isUrgent ? 'urgent' : 'normal'
        });
        
        this.io.emit('new-message', message);
      }
      
      return {
        success: true,
        cardId: card.id,
        cardUrl: card.shortUrl || `https://trello.com/c/${card.id}`,
        message: 'Card creata con successo su Trello'
      };
    } catch (error) {
      console.error('Trello: Errore nell\'invio del messaggio:', error);
      throw error;
    }
  }

  // Polling automatico per nuove card
  startPolling(intervalMinutes = 5) {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
    }

    if (!this.isAuthenticated) {
      console.log('Trello: Polling non avviato - servizio non autenticato');
      return;
    }

    console.log(`Trello: Avvio polling ogni ${intervalMinutes} minuti`);
    
    this.pollingInterval = setInterval(async () => {
      try {
        await this.checkForNewCards();
      } catch (error) {
        console.error('Trello: Errore durante il polling:', error);
      }
    }, intervalMinutes * 60 * 1000);

    // Prima esecuzione immediata
    this.checkForNewCards();
  }

  stopPolling() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
      console.log('Trello: Polling fermato');
    }
  }

  async checkForNewCards() {
    if (!this.io) return;

    try {
      // Ottieni le card recenti (ultime 24 ore)
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [urgentCards, genericCards] = await Promise.all([
        this.getCardsFromList(this.urgentListId),
        this.getCardsFromList(this.genericListId)
      ]);

      const recentCards = [
        ...urgentCards.map(card => ({ ...card, priority: 'urgent' })),
        ...genericCards.map(card => ({ ...card, priority: 'normal' }))
      ].filter(card => new Date(card.dateLastActivity) > oneDayAgo);

      // Emetti i messaggi per le card recenti
      recentCards.forEach(card => {
        const message = this.cardToMessage(card);
        this.io.emit('new-message', message);
      });

      if (recentCards.length > 0) {
        console.log(`Trello: Inviate ${recentCards.length} card recenti come messaggi`);
      }
    } catch (error) {
      console.error('Trello: Errore nel controllo nuove card:', error);
    }
  }

  isConnected() {
    return this.isAuthenticated;
  }

  disconnect() {
    this.stopPolling();
    console.log('Trello: Disconnesso');
  }

  // Metodi di utilità
  getUrgentListId() {
    return this.urgentListId;
  }

  getGenericListId() {
    return this.genericListId;
  }

  getBoardId() {
    return this.boardId;
  }
}

module.exports = TrelloConnector;