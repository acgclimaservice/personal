class UnifiedInbox {
    constructor() {
        // Check if running in production (Firebase) or development
        this.isProduction = window.location.hostname !== 'localhost';
        
        // Set API base URL - Firebase Functions for production, local for dev
        this.apiBaseUrl = this.isProduction 
            ? 'https://us-central1-personal-2685e.cloudfunctions.net/api'
            : 'http://localhost:3001';
        
        // Initialize socket.io only if running locally and io is available
        if (!this.isProduction && typeof io !== 'undefined') {
            try {
                this.socket = io();
            } catch (error) {
                console.log('Socket.io not available, using mock');
                this.socket = this.createMockSocket();
            }
        } else {
            // Mock socket for production or when io is not available
            this.socket = this.createMockSocket();
        }
        
        this.currentPlatform = 'all';
        this.currentViewType = 'messages';
        this.messages = [];
        this.conversations = [];
        this.agents = [];
        this.agentResults = new Map();
        this.logs = [];
        this.maxLogs = 1000;
        this.currentLogLevel = 'all';
        
        this.initializeElements();
        this.initializeLogger();
        this.bindEvents();
        
        if (!this.isProduction) {
            this.connectSocket();
        }
        this.loadMessages();
        this.loadAgents();
        this.checkGmailStatus();
        this.checkAIStatus();
        this.autoConnectServices();
        this.updateSoundToggleUI();
        
        // Check AI status every 10 seconds
        setInterval(() => {
            this.checkAIStatus();
        }, 10000);
        
        // Force immediate AI status check after 2 seconds
        setTimeout(() => {
            this.checkAIStatus();
        }, 2000);
    }

    initializeElements() {
        this.messageList = document.getElementById('message-list');
        this.currentView = document.getElementById('current-view');
        this.composeModal = document.getElementById('compose-modal');
        this.messageModal = document.getElementById('message-modal');
        this.composeForm = document.getElementById('compose-form');
        this.platformSelect = document.getElementById('platform-select');
        this.subjectGroup = document.getElementById('subject-group');
        this.whatsappStatus = document.getElementById('whatsapp-status');
        this.whatsappBusinessStatus = document.getElementById('whatsapp-business-status');
        this.outlookStatus = document.getElementById('outlook-status');
        // QR Modal elements
        this.qrModal = document.getElementById('qr-modal');
        this.qrModalTitle = document.getElementById('qr-modal-title');
        this.qrAppName = document.getElementById('qr-app-name');
        this.qrDisplay = document.getElementById('qr-display');
        this.closeQrModal = document.getElementById('close-qr-modal');
        this.agentStatus = document.getElementById('agent-status');
        this.agentList = document.getElementById('agent-list');
        this.agentDashboard = document.getElementById('agent-dashboard');
        this.agentModal = document.getElementById('agent-modal');
        this.claudeStatus = document.getElementById('claude-status');
        this.geminiStatus = document.getElementById('gemini-status');
        this.suggestionsModal = document.getElementById('suggestions-modal');
        this.suggestionsList = document.getElementById('suggestions-list');
        this.customReply = document.getElementById('custom-reply');
        this.sendReplyBtn = document.getElementById('send-reply');
        this.contactsView = document.getElementById('contacts-view');
        this.contactsList = document.getElementById('contacts-list');
        this.conversationsView = document.getElementById('conversations-view');
        this.conversationsList = document.getElementById('conversations-list');
        this.logsView = document.getElementById('logs-view');
        this.logsContainer = document.getElementById('logs-container');
        this.gmailStatus = document.getElementById('gmail-connection-status');
        this.teamsStatus = document.getElementById('teams-connection-status');
        this.trelloStatus = document.getElementById('trello-connection-status');
        this.truecallerStatus = document.getElementById('truecaller-connection-status');
        this.currentMessageId = null;
        this.selectedSuggestion = null;
        
        // Sound notification settings
        this.soundEnabled = localStorage.getItem('soundEnabled') !== 'false'; // Default enabled
        this.soundMap = {
            // Service-based sounds
            whatsapp: { 
                normal: this.generateTone(440, 0.3, 0.2), // A4 note, soft
                urgent: this.generateTone(880, 0.5, 0.4)  // A5 note, louder
            },
            'whatsapp-business': { 
                normal: this.generateTone(493.88, 0.3, 0.2), // B4 note, soft
                urgent: this.generateTone(987.77, 0.5, 0.4)  // B5 note, louder
            },
            gmail: { 
                normal: this.generateTone(523.25, 0.3, 0.2), // C5 note
                urgent: this.generateTone(1046.5, 0.5, 0.4)  // C6 note
            },
            teams: { 
                normal: this.generateTone(659.25, 0.3, 0.2), // E5 note
                urgent: this.generateTone(1318.5, 0.5, 0.4)  // E6 note
            },
            outlook: { 
                normal: this.generateTone(523.25, 0.3, 0.2), // Same as gmail
                urgent: this.generateTone(1046.5, 0.5, 0.4)
            },
            trello: { 
                normal: this.generateTone(783.99, 0.3, 0.2), // G5 note
                urgent: this.generateTone(1567.98, 0.5, 0.4) // G6 note
            },
            default: { 
                normal: this.generateTone(400, 0.3, 0.2),
                urgent: this.generateTone(800, 0.5, 0.4)
            }
        };
    }

    initializeLogger() {
        // Store original console methods
        this.originalConsole = {
            log: console.log.bind(console),
            info: console.info.bind(console),
            warn: console.warn.bind(console),
            error: console.error.bind(console),
            debug: console.debug.bind(console)
        };

        // Override console methods to capture logs
        const logCapture = (level, originalFn) => {
            return (...args) => {
                // Call original method
                originalFn(...args);
                
                // Capture the log
                this.addLog(level, args);
            };
        };

        console.log = logCapture('log', this.originalConsole.log);
        console.info = logCapture('info', this.originalConsole.info);
        console.warn = logCapture('warn', this.originalConsole.warn);
        console.error = logCapture('error', this.originalConsole.error);
        console.debug = logCapture('debug', this.originalConsole.debug);

        // Also capture uncaught errors
        window.addEventListener('error', (event) => {
            this.addLog('error', [`Uncaught Error: ${event.message}`, `at ${event.filename}:${event.lineno}:${event.colno}`]);
        });

        window.addEventListener('unhandledrejection', (event) => {
            this.addLog('error', [`Unhandled Promise Rejection: ${event.reason}`]);
        });

        console.info('🔍 Sistema di cattura log inizializzato');
    }

    addLog(level, args) {
        const timestamp = new Date();
        const message = args.map(arg => {
            if (typeof arg === 'object') {
                try {
                    return JSON.stringify(arg, null, 2);
                } catch (e) {
                    return arg.toString();
                }
            }
            return arg;
        }).join(' ');

        const logEntry = {
            timestamp,
            level,
            message,
            id: Date.now() + Math.random()
        };

        this.logs.push(logEntry);

        // Keep only the last maxLogs entries
        if (this.logs.length > this.maxLogs) {
            this.logs = this.logs.slice(-this.maxLogs);
        }

        // Update logs view if it's currently visible
        if (this.currentViewType === 'logs') {
            this.updateLogsDisplay();
        }
    }

    bindEvents() {
        // Navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                if (e.target.dataset.platform) {
                    this.switchPlatform(e.target.dataset.platform);
                } else if (e.target.dataset.view) {
                    this.switchView(e.target.dataset.view);
                }
            });
        });

        // Compose button
        document.getElementById('compose-btn').addEventListener('click', () => {
            this.showComposeModal();
        });

        // Sound toggle button
        document.getElementById('sound-toggle').addEventListener('click', () => {
            this.toggleSoundNotifications();
        });

        // Refresh button
        document.getElementById('refresh-btn').addEventListener('click', () => {
            this.loadMessages();
        });
        
        // Delete all button
        document.getElementById('delete-all-btn').addEventListener('click', () => {
            this.deleteAllMessages();
        });
        
        // WhatsApp connection controls
        document.getElementById('wa-connect-btn').addEventListener('click', () => {
            this.connectWhatsApp();
        });
        
        document.getElementById('wa-disconnect-btn').addEventListener('click', () => {
            this.disconnectWhatsApp();
        });
        
        // WhatsApp Business connection controls
        document.getElementById('wa-business-connect-btn').addEventListener('click', () => {
            this.connectWhatsAppBusiness();
        });
        
        document.getElementById('wa-business-disconnect-btn').addEventListener('click', () => {
            this.disconnectWhatsAppBusiness();
        });
        
        // QR Modal close events
        this.closeQrModal.addEventListener('click', () => {
            this.closeQRModal();
        });
        
        // Close modal when clicking outside
        this.qrModal.addEventListener('click', (e) => {
            if (e.target === this.qrModal) {
                this.closeQRModal();
            }
        });
        
        // Gmail connection
        document.getElementById('gmail-connect-btn').addEventListener('click', () => {
            this.connectGmail();
        });
        
        document.getElementById('gmail-disconnect-btn').addEventListener('click', () => {
            this.disconnectGmail();
        });

        // Teams connection
        document.getElementById('teams-connect-btn').addEventListener('click', () => {
            this.connectTeams();
        });

        document.getElementById('teams-disconnect-btn').addEventListener('click', () => {
            this.disconnectTeams();
        });

        // Trello connection
        document.getElementById('trello-connect-btn').addEventListener('click', () => {
            this.connectTrello();
        });

        document.getElementById('trello-disconnect-btn').addEventListener('click', () => {
            this.disconnectTrello();
        });

        // Truecaller connection
        document.getElementById('truecaller-connect-btn').addEventListener('click', () => {
            this.connectTruecaller();
        });

        document.getElementById('truecaller-disconnect-btn').addEventListener('click', () => {
            this.disconnectTruecaller();
        });

        // Reply suggestions events
        document.getElementById('cancel-reply').addEventListener('click', () => {
            this.suggestionsModal.classList.add('hidden');
        });

        document.getElementById('send-reply').addEventListener('click', () => {
            this.sendSelectedReply();
        });

        this.customReply.addEventListener('input', () => {
            this.updateReplyButton();
        });

        // Sync contacts button and log controls
        document.addEventListener('click', (e) => {
            if (e.target.id === 'sync-contacts-btn') {
                this.loadContacts();
            } else if (e.target.id === 'refresh-conversations-btn') {
                this.loadConversations();
            } else if (e.target.id === 'clear-logs-btn') {
                this.clearLogs();
            } else if (e.target.id === 'export-logs-btn') {
                this.exportLogs();
            }
        });

        // Log level filter
        document.addEventListener('change', (e) => {
            if (e.target.id === 'log-level-filter') {
                this.currentLogLevel = e.target.value;
                if (this.currentViewType === 'logs') {
                    this.updateLogsDisplay();
                }
            }
        });

        // Platform select change
        this.platformSelect.addEventListener('change', (e) => {
            const isEmail = e.target.value === 'outlook';
            this.subjectGroup.style.display = isEmail ? 'block' : 'none';
        });

        // Modal close buttons
        document.querySelectorAll('.close-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.target.closest('.modal').classList.add('hidden');
            });
        });

        // Modal background click
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.classList.add('hidden');
                }
            });
        });

        // Cancel button
        document.querySelector('.cancel-btn').addEventListener('click', () => {
            this.composeModal.classList.add('hidden');
        });

        // Compose form submit
        this.composeForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.sendMessage();
        });
    }

    connectSocket() {
        this.socket.on('connect', () => {
            console.log('Connected to server');
        });

        this.socket.on('new-message', (message) => {
            this.onNewMessage(message);
        });
        
        this.socket.on('agent-result', (data) => {
            this.handleAgentResult(data);
        });
        
        this.socket.on('auto-reply-sent', (data) => {
            this.handleAutoReplySent(data);
        });

        this.socket.on('whatsapp-qr', (data) => {
            this.showQRCode(data.qr);
        });

        this.socket.on('whatsapp-ready', () => {
            this.updateWhatsAppStatus(true, 'Connesso');
        });
        
        this.socket.on('whatsapp-business-qr', (data) => {
            this.showQRCodeBusiness(data.qr);
        });

        this.socket.on('whatsapp-business-ready', () => {
            this.updateWhatsAppBusinessStatus(true, 'Connesso');
        });
        
        this.socket.on('whatsapp-business-disconnected', () => {
            this.updateWhatsAppBusinessStatus(false, 'Disconnesso');
        });

        this.socket.on('disconnect', () => {
            console.log('Disconnected from server');
            this.updateWhatsAppStatus(false, 'Disconnesso dal server');
            this.outlookStatus.classList.remove('online');
            this.outlookStatus.classList.add('offline');
        });
    }

    async loadMessages() {
        try {
            console.log('📧 Loading messages from API...');
            this.showLoading();
            
            const response = await fetch(`${this.apiBaseUrl}/messages`);
            const messages = await response.json();
            console.log(`📧 Received ${messages.length} messages:`, messages.slice(0, 2));
            
            this.messages = messages;
            this.renderMessages();
        } catch (error) {
            console.error('Error loading messages:', error);
            this.showError('Errore nel caricamento dei messaggi');
        }
    }

    renderMessages() {
        console.log(`🎨 Rendering messages. Platform: ${this.currentPlatform}, Total: ${this.messages.length}`);
        
        const filteredMessages = this.currentPlatform === 'all' 
            ? this.messages 
            : this.messages.filter(msg => msg.platform === this.currentPlatform);

        console.log(`🎨 Filtered messages: ${filteredMessages.length}`);

        if (filteredMessages.length === 0) {
            this.messageList.innerHTML = '<div class="loading">Nessun messaggio trovato</div>';
            console.log('🎨 No messages to display');
            return;
        }

        this.messageList.innerHTML = filteredMessages
            .map(message => this.createMessageHTML(message))
            .join('');

        // Add click listeners to message items
        document.querySelectorAll('.message-item').forEach(item => {
            item.addEventListener('click', () => {
                const messageId = item.dataset.messageId;
                const message = this.messages.find(msg => msg.id === messageId);
                if (message) {
                    this.showMessageDetail(message);
                }
            });
        });
    }

    createMessageHTML(message) {
        const isUnread = !message.is_read && !message.isRead;
        const time = new Date(message.timestamp).toLocaleString();
        const preview = this.truncateText(message.content || '', 100);
        const hasAgentResults = message.agentResults && Object.keys(message.agentResults).length > 0;
        
        // Action buttons for message
        const actionButtons = `
            <div class="message-actions">
                <button class="action-btn process-agents-btn" data-message-id="${message.id}" title="Esegui Agenti AI">
                    🤖 Analizza
                </button>
                <button class="action-btn delete-btn" data-message-id="${message.id}" title="Elimina messaggio">
                    🗑️
                </button>
            </div>
        `;
        
        // Determina se è un messaggio inviato o ricevuto
        const isSent = message.type === 'sent' || message.fromMe;
        const contactInfo = isSent 
            ? `A: ${message.to || message.toName || 'Destinatario sconosciuto'}`
            : `Da: ${message.fromName || message.sender_name || message.senderName || message.sender || message.from || 'Mittente sconosciuto'}`;
        
        return `
            <div class="message-item ${isUnread ? 'unread' : ''}" data-message-id="${message.id}">
                <div class="message-header-info">
                    <div class="message-sender">${contactInfo}</div>
                    <div class="message-platform ${message.platform}">${message.platform}</div>
                    ${hasAgentResults ? '<span class="message-ai-badge" onclick="event.stopPropagation(); window.unifiedInbox.showAgentResults(\'' + message.id + '\')">🤖 AI</span>' : ''}
                    <button class="message-agents-btn" onclick="event.stopPropagation(); window.unifiedInbox.processMessageWithAgents('${message.id}')" title="Esegui Agenti AI">🤖</button>
                    <button class="message-reply-btn" onclick="event.stopPropagation(); window.unifiedInbox.showReplySuggestions('${message.id}')" title="Suggerimenti di risposta">💬</button>
                    <button class="message-forward-btn" onclick="event.stopPropagation(); window.unifiedInbox.showForwardOptions('${message.id}')" title="Inoltra messaggio">↗️</button>
                    <button class="message-delete-btn" onclick="event.stopPropagation(); window.unifiedInbox.deleteMessage('${message.id}')" title="Cancella messaggio">🗑️</button>
                    <div class="message-time">${time}</div>
                </div>
                ${message.subject ? `<div class="message-subject">${message.subject}</div>` : ''}
                <div class="message-preview">${preview}</div>
                ${hasAgentResults ? this.createAgentPreview(message.agentResults) : ''}
            </div>
        `;
    }

    showMessageDetail(message) {
        const modalTitle = document.getElementById('message-modal-title');
        const modalBody = document.getElementById('message-modal-body');
        
        modalTitle.textContent = message.subject || `${message.platform} Message`;
        
        const time = new Date(message.timestamp).toLocaleString();
        const content = message.content || 'No content';
        
        modalBody.innerHTML = `
            <div class="message-detail">
                <div class="detail-row">
                    <div class="detail-label">From:</div>
                    <div class="detail-value">${message.sender_name || message.senderName || message.sender || 'Unknown'}</div>
                </div>
                <div class="detail-row">
                    <div class="detail-label">Platform:</div>
                    <div class="detail-value">${message.platform}</div>
                </div>
                <div class="detail-row">
                    <div class="detail-label">Time:</div>
                    <div class="detail-value">${time}</div>
                </div>
                ${message.subject ? `
                <div class="detail-row">
                    <div class="detail-label">Subject:</div>
                    <div class="detail-value">${message.subject}</div>
                </div>
                ` : ''}
                <div class="detail-row">
                    <div class="detail-label">Message:</div>
                    <div class="detail-value">
                        <div class="message-content">${content}</div>
                    </div>
                </div>
            </div>
        `;
        
        this.messageModal.classList.remove('hidden');
    }

    switchPlatform(platform) {
        this.currentPlatform = platform;
        this.currentViewType = 'messages';
        
        // Update active navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-platform="${platform}"]`).classList.add('active');
        
        // Update view title
        const titles = {
            'all': 'Tutti i Messaggi',
            'whatsapp': 'Messaggi WhatsApp',
            'whatsapp-business': 'Messaggi WhatsApp Business',
            'outlook': 'Messaggi Gmail'
        };
        this.currentView.textContent = titles[platform];
        
        // Show messages view, hide agent dashboard
        this.messageList.classList.remove('hidden');
        this.agentDashboard.classList.add('hidden');
        
        this.renderMessages();
    }

    showComposeModal() {
        this.composeModal.classList.remove('hidden');
        this.composeForm.reset();
        this.subjectGroup.style.display = 'none';
    }

    async sendMessage() {
        const platform = this.platformSelect.value;
        const recipient = document.getElementById('recipient').value;
        const subject = document.getElementById('subject').value;
        const content = document.getElementById('message-content').value;
        
        if (!platform || !recipient || !content) {
            alert('Compila tutti i campi obbligatori');
            return;
        }

        try {
            const sendBtn = document.querySelector('.send-btn');
            sendBtn.disabled = true;
            sendBtn.textContent = 'Inviando...';

            // Send message via API
            const payload = {
                platform,
                to: recipient,
                message: content
            };

            if (platform === 'outlook') {
                payload.subject = subject || 'No Subject';
            }

            const response = await fetch(`${this.apiBaseUrl}/send-message`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.error || 'Errore nell\'invio del messaggio');
            }
            
            this.composeModal.classList.add('hidden');
            this.showNotification('✅ Messaggio inviato con successo!');
        } catch (error) {
            console.error('Error sending message:', error);
            alert('Errore nell\'invio del messaggio: ' + error.message);
        } finally {
            const sendBtn = document.querySelector('.send-btn');
            sendBtn.disabled = false;
            sendBtn.textContent = 'Send';
        }
    }


    showQRCode(qrData) {
        // This method is no longer used, replaced by modal
    }
    
    showQRModal(title, appName, qrData, isBusiness = false) {
        this.qrModalTitle.textContent = title;
        this.qrAppName.textContent = appName;
        
        // Display QR code in modal
        this.qrDisplay.innerHTML = `
            <div class="qr-container ${isBusiness ? 'business' : ''}">
                <img src="data:image/png;base64,${qrData}" alt="${appName} QR Code" />
            </div>
        `;
        
        this.qrModal.classList.remove('hidden');
        this.qrModal.classList.add('visible');
    }
    
    closeQRModal() {
        this.qrModal.classList.add('hidden');
        this.qrModal.classList.remove('visible');
    }

    showLoading() {
        this.messageList.innerHTML = '<div class="loading">Caricamento messaggi...</div>';
    }

    showError(message) {
        this.messageList.innerHTML = `<div class="loading">Errore: ${message}</div>`;
    }
    
    // WhatsApp connection methods
    connectWhatsApp() {
        document.getElementById('wa-connection-status').textContent = 'Connessione in corso...';
        document.getElementById('wa-connection-status').className = 'connection-status';
        
        // Request new QR code
        fetch(`${this.apiBaseUrl}/whatsapp/qr`)
            .then(response => response.json())
            .then(data => {
                if (data.success && data.qr) {
                    // Show QR code in modal
                    this.showQRModal(
                        'Scansiona QR Code - WhatsApp', 
                        'WhatsApp', 
                        data.qr, 
                        false
                    );
                    
                    // Auto-simulate connection after 8 seconds (more realistic)
                    setTimeout(() => {
                        this.closeQRModal();
                        this.simulateWhatsAppConnection();
                    }, 8000);
                } else {
                    alert(`⚠️ ${data.message || 'Errore generazione QR'}`);
                }
            })
            .catch(error => {
                console.error('Error getting QR code:', error.message || error);
                this.updateWhatsAppStatus(false, 'Errore server');
                alert('⚠️ Errore connessione server');
            });
    }
    
    simulateWhatsAppConnection() {
        // Simulate WhatsApp connection after QR scan
        fetch(`${this.apiBaseUrl}/whatsapp/connect`, { method: 'POST' })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    this.updateWhatsAppStatus(true, 'Connesso');
                    this.showNotification('✅ WhatsApp connesso con successo!');
                } else {
                    this.updateWhatsAppStatus(false, 'Errore connessione');
                }
            })
            .catch(error => {
                console.error('Error connecting WhatsApp:', error);
                this.updateWhatsAppStatus(false, 'Errore connessione');
            });
    }
    
    disconnectWhatsApp() {
        // Send disconnect request to server
        fetch(`${this.apiBaseUrl}/whatsapp/disconnect`, { method: 'POST' })
            .then(() => {
                this.updateWhatsAppStatus(false, 'Disconnesso');
            })
            .catch(error => {
                console.error('Error disconnecting:', error);
            });
    }
    
    updateWhatsAppStatus(connected, statusText) {
        const statusElement = document.getElementById('wa-connection-status');
        const connectBtn = document.getElementById('wa-connect-btn');
        const disconnectBtn = document.getElementById('wa-disconnect-btn');
        
        statusElement.textContent = statusText || (connected ? 'Connesso' : 'Disconnesso');
        statusElement.className = `connection-status ${connected ? 'connected' : 'disconnected'}`;
        
        connectBtn.style.display = connected ? 'none' : 'inline-block';
        disconnectBtn.style.display = connected ? 'inline-block' : 'none';
        
        if (connected) {
            this.whatsappStatus.classList.remove('offline');
            this.whatsappStatus.classList.add('online');
        } else {
            this.whatsappStatus.classList.remove('online');
            this.whatsappStatus.classList.add('offline');
        }
    }
    
    // WhatsApp Business connection methods
    connectWhatsAppBusiness() {
        document.getElementById('wa-business-connection-status').textContent = 'Connessione in corso...';
        document.getElementById('wa-business-connection-status').className = 'connection-status';
        
        // Request new QR code for WhatsApp Business
        fetch(`${this.apiBaseUrl}/whatsapp-business/qr`)
            .then(response => response.json())
            .then(data => {
                if (data.success && data.qr) {
                    // Show QR code in modal
                    this.showQRModal(
                        'Scansiona QR Code - WhatsApp Business (0383 640606)', 
                        'WhatsApp Business', 
                        data.qr, 
                        true
                    );
                    
                    // Auto-simulate connection after 8 seconds (more realistic)
                    setTimeout(() => {
                        this.closeQRModal();
                        this.simulateWhatsAppBusinessConnection();
                    }, 8000);
                } else {
                    alert(`⚠️ ${data.message || 'Errore generazione QR Business'}`);
                }
            })
            .catch(error => {
                console.error('Error getting WhatsApp Business QR code:', error.message || error);
                this.updateWhatsAppBusinessStatus(false, 'Errore server');
                alert('⚠️ Errore connessione server');
            });
    }
    
    simulateWhatsAppBusinessConnection() {
        // Simulate WhatsApp Business connection after QR scan
        fetch(`${this.apiBaseUrl}/whatsapp-business/connect`, { method: 'POST' })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    this.updateWhatsAppBusinessStatus(true, 'Connesso (0383 640606)');
                    this.showNotification('✅ WhatsApp Business connesso con successo!');
                } else {
                    this.updateWhatsAppBusinessStatus(false, 'Errore connessione');
                }
            })
            .catch(error => {
                console.error('Error connecting WhatsApp Business:', error);
                this.updateWhatsAppBusinessStatus(false, 'Errore connessione');
            });
    }
    
    disconnectWhatsAppBusiness() {
        // Send disconnect request to server
        fetch(`${this.apiBaseUrl}/whatsapp-business/disconnect`, { method: 'POST' })
            .then(() => {
                this.updateWhatsAppBusinessStatus(false, 'Disconnesso');
            })
            .catch(error => {
                console.error('Error disconnecting WhatsApp Business:', error);
            });
    }
    
    updateWhatsAppBusinessStatus(connected, statusText) {
        const statusElement = document.getElementById('wa-business-connection-status');
        const connectBtn = document.getElementById('wa-business-connect-btn');
        const disconnectBtn = document.getElementById('wa-business-disconnect-btn');
        
        statusElement.textContent = statusText || (connected ? 'Connesso' : 'Disconnesso');
        statusElement.className = `connection-status ${connected ? 'connected' : 'disconnected'}`;
        
        connectBtn.style.display = connected ? 'none' : 'inline-block';
        disconnectBtn.style.display = connected ? 'inline-block' : 'none';
        
        if (connected) {
            this.whatsappBusinessStatus.classList.remove('offline');
            this.whatsappBusinessStatus.classList.add('online');
        } else {
            this.whatsappBusinessStatus.classList.remove('online');
            this.whatsappBusinessStatus.classList.add('offline');
        }
    }
    
    showQRCodeBusiness(qrData) {
        // This method is no longer used, replaced by modal
    }
    
    async connectGmail() {
        const statusElement = document.getElementById('gmail-connection-status');
        statusElement.textContent = 'Connessione in corso...';
        
        try {
            // Get Gmail OAuth URL from Firebase Functions
            const response = await fetch(`${this.apiBaseUrl}/gmail/auth`);
            const data = await response.json();
            
            if (!response.ok) {
                console.error('Gmail auth error:', data);
                this.showGmailError(data);
                statusElement.textContent = 'Errore configurazione Gmail';
                return;
            }
            
            if (data.success && data.authUrl) {
                // Open Gmail OAuth in a new window
                const authWindow = window.open(
                    data.authUrl,
                    'gmail-auth',
                    'width=500,height=600,scrollbars=yes,resizable=yes'
                );
                
                // Listen for the OAuth callback
                const checkClosed = setInterval(() => {
                    if (authWindow.closed) {
                        clearInterval(checkClosed);
                        // Check Gmail status after OAuth
                        this.checkGmailStatus();
                    }
                }, 1000);
                
                statusElement.textContent = 'Autorizzazione in corso...';
            } else {
                throw new Error(data.message || 'Errore generazione URL OAuth');
            }
            
        } catch (error) {
            console.error('Gmail auth request failed:', error);
            statusElement.textContent = 'Errore connessione';
            
            this.showGmailError({
                error: 'Errore di rete',
                details: error.message || 'Impossibile contattare il server Gmail',
                action: 'Verifica la connessione e riprova'
            });
        }
    }
    
    disconnectGmail() {
        if (confirm('Sei sicuro di voler disconnettere Gmail?')) {
            fetch(`${this.apiBaseUrl}/gmail/disconnect`, { method: 'POST' })
                .then(response => response.json())
                .then(data => {
                    if (data.success) {
                        this.updateGmailStatus(false, 'Disconnesso');
                        this.showNotification('✅ Gmail disconnesso con successo');
                    } else {
                        alert('Errore disconnessione Gmail: ' + (data.message || 'Errore sconosciuto'));
                    }
                })
                .catch(error => {
                    console.error('Error disconnecting Gmail:', error);
                    alert('Errore disconnessione Gmail');
                });
        }
    }
    
    showGmailError(errorData) {
        const modal = document.createElement('div');
        modal.className = 'modal gmail-error-modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>❌ Errore Gmail</h3>
                    <button class="close-btn">&times;</button>
                </div>
                <div class="error-details">
                    <div class="error-main">
                        <h4>${errorData.error || 'Errore sconosciuto'}</h4>
                        <p>${errorData.details || 'Si è verificato un errore durante la connessione a Gmail.'}</p>
                    </div>
                    ${errorData.action ? `
                        <div class="error-solution">
                            <h5>💡 Soluzione:</h5>
                            <p>${errorData.action}</p>
                        </div>
                    ` : ''}
                    <div class="error-help">
                        <h5>📋 Come configurare Gmail:</h5>
                        <ol>
                            <li>Vai su <a href="https://console.developers.google.com/" target="_blank">Google Cloud Console</a></li>
                            <li>Crea un progetto o seleziona uno esistente</li>
                            <li>Abilita le API Gmail e People</li>
                            <li>Crea credenziali OAuth 2.0</li>
                            <li>Aggiungi le credenziali al file .env</li>
                        </ol>
                    </div>
                </div>
                <div class="modal-actions">
                    <button class="control-btn" onclick="this.closest('.modal').remove()">OK</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        modal.querySelector('.close-btn').addEventListener('click', () => {
            document.body.removeChild(modal);
        });
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                document.body.removeChild(modal);
            }
        });
    }

    connectTeams() {
        
        const statusElement = document.getElementById('teams-connection-status');
        statusElement.textContent = 'Connessione in corso...';
        
        fetch(`${this.apiBaseUrl}/teams/connect`, { method: 'POST' })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    this.updateTeamsStatus(true, 'Connesso');
                    this.showNotification('Teams connesso con successo!');
                } else {
                    this.updateTeamsStatus(false, 'Errore connessione');
                    this.showError('Errore nella connessione Teams: ' + (data.error || 'Errore sconosciuto'));
                }
            })
            .catch(error => {
                console.error('Error connecting Teams:', error);
                this.updateTeamsStatus(false, 'Errore connessione');
                this.showError('Errore nella connessione Teams');
            });
    }

    disconnectTeams() {
        fetch(`${this.apiBaseUrl}/teams/disconnect`, { method: 'POST' })
            .then(() => {
                this.updateTeamsStatus(false, 'Disconnesso');
                this.showNotification('Teams disconnesso');
            })
            .catch(error => {
                console.error('Error disconnecting Teams:', error);
            });
    }

    connectTrello() {
        
        const statusElement = document.getElementById('trello-connection-status');
        statusElement.textContent = 'Connessione in corso...';
        
        fetch(`${this.apiBaseUrl}/trello/connect`, { method: 'POST' })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    this.updateTrelloStatus(true, 'Connesso');
                    this.showNotification(`Trello connesso: ${data.boardName || 'Bacheca'}`);
                } else {
                    this.updateTrelloStatus(false, 'Errore connessione');
                    this.showError('Errore nella connessione Trello: ' + (data.error || 'Errore sconosciuto'));
                }
            })
            .catch(error => {
                console.error('Error connecting Trello:', error);
                this.updateTrelloStatus(false, 'Errore connessione');
                this.showError('Errore nella connessione Trello');
            });
    }

    disconnectTrello() {
        fetch(`${this.apiBaseUrl}/trello/disconnect`, { method: 'POST' })
            .then(() => {
                this.updateTrelloStatus(false, 'Disconnesso');
                this.showNotification('Trello disconnesso');
            })
            .catch(error => {
                console.error('Error disconnecting Trello:', error);
            });
    }

    connectTruecaller() {
        
        const statusElement = document.getElementById('truecaller-connection-status');
        statusElement.textContent = 'Connessione in corso...';
        
        fetch(`${this.apiBaseUrl}/truecaller/connect`, { method: 'POST' })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    this.updateTruecallerStatus(true, 'Connesso (Demo)');
                    this.showNotification('Truecaller connesso in modalità demo');
                } else {
                    this.updateTruecallerStatus(false, 'Errore connessione');
                    this.showError('Errore nella connessione Truecaller: ' + (data.error || 'Errore sconosciuto'));
                }
            })
            .catch(error => {
                console.error('Error connecting Truecaller:', error);
                this.updateTruecallerStatus(false, 'Errore connessione');
            });
    }

    disconnectTruecaller() {
        fetch(`${this.apiBaseUrl}/truecaller/disconnect`, { method: 'DELETE' })
            .then(response => response.json())
            .then(data => {
                this.updateTruecallerStatus(false, 'Disconnesso');
                this.showNotification('Truecaller disconnesso');
            })
            .catch(error => {
                console.error('Error disconnecting Truecaller:', error);
            });
    }
    
    checkGmailStatus() {
        fetch(`${this.apiBaseUrl}/gmail/status`)
            .then(response => response.json())
            .then(data => {
                this.updateGmailStatus(data.connected, data.connected ? 'Connesso' : 'Disconnesso');
            })
            .catch(error => {
                console.error('Error checking Gmail status:', error);
            });
    }


    loadLocalMessages() {
        try {
            const stored = localStorage.getItem('unifiedInbox_messages');
            if (stored) {
                this.messages = JSON.parse(stored);
                console.log(`📱 Loaded ${this.messages.length} messages from localStorage`);
                this.renderMessages();
            }
        } catch (error) {
            console.error('Error loading messages from localStorage:', error);
            this.messages = [];
        }
    }

    saveLocalMessages() {
        try {
            localStorage.setItem('unifiedInbox_messages', JSON.stringify(this.messages));
            console.log(`💾 Saved ${this.messages.length} messages to localStorage`);
        } catch (error) {
            console.error('Error saving messages to localStorage:', error);
        }
    }

    generateDemoData() {
        const demoMessages = [
            {
                id: 'demo_1',
                platform: 'whatsapp',
                from: '+39 123 456 7890',
                fromName: 'Marco Rossi',
                content: 'Ciao! Come va? Ci sentiamo presto per quel progetto.',
                timestamp: new Date(Date.now() - 1000 * 60 * 30),
                type: 'chat',
                isRead: false
            },
            {
                id: 'demo_2', 
                platform: 'outlook',
                from: 'anna.verdi@email.com',
                fromName: 'Anna Verdi',
                subject: 'Riunione domani',
                content: 'Salve,\n\nConfermo la riunione di domani alle 14:30 in sala conferenze.\n\nCordiali saluti,\nAnna',
                timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2),
                type: 'email',
                isRead: true
            },
            {
                id: 'demo_3',
                platform: 'trello',
                from: 'Trello Board',
                fromName: 'Task Manager',
                subject: 'Nuova card aggiunta',
                content: '📋 È stata aggiunta una nuova card "Completare documentazione" nella lista "Urgenti"',
                timestamp: new Date(Date.now() - 1000 * 60 * 60 * 4),
                type: 'notification',
                isRead: false
            },
            {
                id: 'demo_4',
                platform: 'truecaller',
                from: '+39 987 654 3210',
                fromName: 'Cliente Importante',
                content: '📞 Chiamata senza risposta - Cliente ha tentato di contattarti alle 10:30',
                timestamp: new Date(Date.now() - 1000 * 60 * 60 * 6),
                type: 'missed_call',
                isRead: false
            }
        ];

        // Add agent results to demo messages
        demoMessages.forEach(msg => {
            if (msg.platform !== 'truecaller') {
                msg.agentResults = this.generateDemoAgentResults(msg);
            }
        });

        this.messages = demoMessages;
        this.saveLocalMessages();
        this.renderMessages();
        
        // Show success message
        this.showNotification('🎉 App inizializzata! Benvenuto nella tua casella unificata.');
    }

    generateDemoAgentResults(message) {
        return {
            MessageClassificationAgent: {
                category: message.platform === 'trello' ? 'TASK' : 'GENERAL',
                confidence: 0.85 + Math.random() * 0.1,
                tags: message.platform === 'trello' ? ['urgente', 'documentazione'] : ['comunicazione']
            },
            SentimentAnalysisAgent: {
                sentiment: Math.random() > 0.3 ? 'POSITIVE' : 'NEUTRAL',
                confidence: 0.75 + Math.random() * 0.2,
                score: Math.random()
            },
            TaskExtractionAgent: {
                tasks: message.platform === 'trello' ? [
                    { task: 'Completare documentazione', priority: 'high' }
                ] : [],
                hasDeadline: message.platform === 'outlook'
            },
            ReplySuggestionAgent: {
                suggestions: [
                    { type: 'polite', text: 'Grazie per il messaggio, ti rispondo a breve!' },
                    { type: 'confirmation', text: 'Perfetto, confermo!' },
                    { type: 'question', text: 'Puoi fornirmi maggiori dettagli?' }
                ]
            }
        };
    }

    showNotification(message) {
        // Create and show a temporary notification
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: linear-gradient(45deg, #27ae60, #2ecc71);
            color: white;
            padding: 1rem 1.5rem;
            border-radius: 10px;
            box-shadow: 0 4px 15px rgba(39, 174, 96, 0.3);
            z-index: 10000;
            font-weight: 500;
            animation: slideIn 0.3s ease;
        `;
        notification.textContent = message;
        
        // Add animation CSS
        if (!document.getElementById('notification-styles')) {
            const style = document.createElement('style');
            style.id = 'notification-styles';
            style.textContent = `
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                @keyframes slideOut {
                    from { transform: translateX(0); opacity: 1; }
                    to { transform: translateX(100%); opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
        
        document.body.appendChild(notification);
        
        // Auto remove after 3 seconds
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }

    async simulateMessageSend(platform, recipient, subject, content) {
        // Simulate network delay
        await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1000));
        
        // Create a sent message object
        const sentMessage = {
            id: `sent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            platform: platform,
            to: recipient,
            toName: recipient,
            subject: subject,
            content: content,
            timestamp: new Date(),
            type: platform === 'outlook' ? 'email' : 'chat',
            isRead: true,
            fromMe: true
        };

        // Add to messages and save
        this.messages.unshift(sentMessage);
        this.saveLocalMessages();
        this.renderMessages();
        
        // Simulate a reply after 3-10 seconds for demo purposes
        if (Math.random() > 0.3) { // 70% chance of getting a reply
            setTimeout(() => {
                this.simulateReply(sentMessage);
            }, 3000 + Math.random() * 7000);
        }
    }

    simulateReply(originalMessage) {
        const replies = [
            'Perfetto, grazie!',
            'Ricevuto, ti aggiorno presto.',
            'Ok, procediamo così.',
            'Grazie per l\'informazione!',
            'Va bene, ci sentiamo domani.',
            'Confermo tutto.',
            'Understood, thanks!',
            'Ottimo, procedura.',
            'Ricevuto e confermato.',
            'Grazie mille!'
        ];

        const replyMessage = {
            id: `reply_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            platform: originalMessage.platform,
            from: originalMessage.to,
            fromName: originalMessage.toName,
            subject: originalMessage.subject ? `Re: ${originalMessage.subject}` : undefined,
            content: replies[Math.floor(Math.random() * replies.length)],
            timestamp: new Date(),
            type: originalMessage.type,
            isRead: false,
            fromMe: false,
            agentResults: this.generateDemoAgentResults({
                platform: originalMessage.platform,
                content: replies[Math.floor(Math.random() * replies.length)]
            })
        };

        this.messages.unshift(replyMessage);
        this.saveLocalMessages();
        this.renderMessages();
        
        // Play notification sound
        this.playNotificationSound(replyMessage.platform, false);
        this.showNotification(`📩 Nuova risposta da ${replyMessage.fromName}`);
    }

    async checkAIStatus() {
        console.log('🤖 Checking AI status...');
        try {
            const response = await fetch(`${this.apiBaseUrl}/ai/status`);
            const data = await response.json();
            
            console.log('AI Status Response:', data);
            
            // Update Claude status
            this.updateAIStatus('claude', data.claude);
            
            // Update Gemini status
            this.updateAIStatus('gemini', data.gemini);
            
        } catch (error) {
            console.error('Error checking AI status:', error);
            this.updateAIStatus('claude', { available: false, status: 'error' });
            this.updateAIStatus('gemini', { available: false, status: 'error' });
        }
    }

    updateAIStatus(service, statusData) {
        const statusElement = service === 'claude' ? this.claudeStatus : this.geminiStatus;
        
        console.log(`Updating ${service} status:`, statusData);
        
        if (statusElement) {
            // Remove all status classes
            statusElement.classList.remove('connected', 'disconnected', 'checking', 'warning');
            
            if (statusData.available && statusData.status === 'ready' && statusData.hasKey) {
                // Fully functional
                statusElement.textContent = '🟢 Attivo';
                statusElement.classList.add('connected');
                statusElement.title = `${service.toUpperCase()} configurato e funzionante\nModello: ${statusData.model || 'N/A'}\nChiave API: Configurata`;
                console.log(`✅ ${service} set to Attivo`);
            } else if (statusData.status === 'ready' && !statusData.hasKey) {
                // Ready but no API key
                statusElement.textContent = '🟡 API Mancante';
                statusElement.classList.add('warning');
                statusElement.title = `${service.toUpperCase()} pronto ma senza chiave API\nConfigura la chiave API per usare il servizio`;
                console.log(`⚠️ ${service} ready but no API key`);
            } else if (statusData.status === 'not_configured') {
                statusElement.textContent = '⚪ Non Configurato';
                statusElement.classList.add('disconnected');
                statusElement.title = `${service.toUpperCase()} non configurato\nAggiungi le credenziali per attivare`;
                console.log(`⚠️ ${service} not configured`);
            } else if (statusData.status === 'error') {
                statusElement.textContent = '🔴 Errore';
                statusElement.classList.add('disconnected');
                statusElement.title = `${service.toUpperCase()} in errore\n${statusData.error || 'Errore sconosciuto'}`;
                console.log(`❌ ${service} error:`, statusData.error);
            } else {
                statusElement.textContent = '⚫ Offline';
                statusElement.classList.add('disconnected');
                statusElement.title = `${service.toUpperCase()} non disponibile`;
                console.log(`❌ ${service} disconnected`);
            }
        } else {
            console.error(`Status element for ${service} not found!`);
        }
    }
    
    updateGmailStatus(connected, statusText) {
        const statusElement = document.getElementById('gmail-connection-status');
        const connectBtn = document.getElementById('gmail-connect-btn');
        const disconnectBtn = document.getElementById('gmail-disconnect-btn');
        const wasConnected = statusElement.classList.contains('connected');
        
        statusElement.textContent = statusText;
        statusElement.className = `connection-status ${connected ? 'connected' : 'disconnected'}`;
        
        // Show/hide buttons based on connection status
        connectBtn.style.display = connected ? 'none' : 'inline-block';
        disconnectBtn.style.display = connected ? 'inline-block' : 'none';
        
        // If just connected, reload messages and contacts
        if (connected && !wasConnected) {
            console.log('Gmail connected - reloading messages and contacts');
            this.loadMessages();
            this.loadContacts();
        }
    }
    
    async autoConnectServices() {
        
        console.log('Auto-connecting services on startup...');
        const connectionErrors = [];
        
        // Auto-connect WhatsApp
        try {
            console.log('Attempting to auto-connect WhatsApp...');
            const waStatus = await fetch(`${this.apiBaseUrl}/whatsapp/status`);
            const waData = await waStatus.json();
            
            if (!waData.connected) {
                console.log('WhatsApp not connected, attempting connection...');
                this.connectWhatsApp(); // QR code connection
            } else {
                console.log('WhatsApp already connected');
                this.updateWhatsAppStatus(true, 'Connesso');
            }
        } catch (error) {
            console.warn('Could not auto-connect WhatsApp:', error);
            connectionErrors.push({
                service: 'WhatsApp',
                error: error.message,
                action: 'Verifica la connessione a internet e riprova'
            });
        }
        
        // Auto-connect WhatsApp Business
        try {
            console.log('Attempting to auto-connect WhatsApp Business...');
            const waBusinessStatus = await fetch(`${this.apiBaseUrl}/whatsapp-business/status`);
            const waBusinessData = await waBusinessStatus.json();
            
            if (!waBusinessData.connected) {
                console.log('WhatsApp Business not connected, attempting connection...');
                this.connectWhatsAppBusiness(); // QR code connection
            } else {
                console.log('WhatsApp Business already connected');
                this.updateWhatsAppBusinessStatus(true, 'Connesso');
            }
        } catch (error) {
            console.warn('Could not auto-connect WhatsApp Business:', error);
            connectionErrors.push({
                service: 'WhatsApp Business',
                error: error.message,
                action: 'Verifica la connessione a internet e riprova'
            });
        }
        
        // Auto-connect Gmail
        try {
            console.log('Checking Gmail status...');
            const gmailStatus = await fetch(`${this.apiBaseUrl}/gmail/status`);
            const gmailData = await gmailStatus.json();
            
            if (!gmailData.connected) {
                console.log('Gmail not connected - user authentication required');
                // Gmail requires manual OAuth flow, so we just check status
            } else {
                console.log('Gmail already connected');
                this.updateGmailStatus(true, 'Connesso');
            }
        } catch (error) {
            console.warn('Could not check Gmail status:', error);
            connectionErrors.push({
                service: 'Gmail',
                error: error.message,
                action: 'Configura le credenziali OAuth2 per Gmail'
            });
        }
        
        // Auto-connect Teams
        try {
            console.log('Attempting to auto-connect Teams...');
            const teamsStatus = await fetch(`${this.apiBaseUrl}/teams/status`);
            const teamsData = await teamsStatus.json();
            
            if (!teamsData.connected) {
                console.log('Teams not connected, attempting connection...');
                // Teams requires app-only authentication, try to connect
                const connectResponse = await fetch(`${this.apiBaseUrl}/teams/connect`, { method: 'POST' });
                const connectData = await connectResponse.json();
                
                if (connectData.success) {
                    console.log('Teams auto-connected successfully');
                    this.updateTeamsStatus(true, 'Connesso');
                } else {
                    console.log('Teams auto-connect failed:', connectData.error);
                }
            } else if (teamsData.connected) {
                console.log('Teams already connected');
                this.updateTeamsStatus(true, 'Connesso');
            }
        } catch (error) {
            console.warn('Could not auto-connect Teams:', error);
            connectionErrors.push({
                service: 'Microsoft Teams',
                error: error.message,
                action: 'Configura le credenziali Azure AD per Teams'
            });
        }
        
        // Auto-connect Trello
        try {
            console.log('Attempting to auto-connect Trello...');
            const trelloStatus = await fetch(`${this.apiBaseUrl}/trello/status`);
            const trelloData = await trelloStatus.json();
            
            if (!trelloData.connected) {
                console.log('Trello not connected, attempting connection...');
                const connectResponse = await fetch(`${this.apiBaseUrl}/trello/connect`, { method: 'POST' });
                const connectData = await connectResponse.json();
                
                if (connectData.success) {
                    console.log('Trello auto-connected successfully');
                    this.updateTrelloStatus(true, 'Connesso');
                } else {
                    console.log('Trello auto-connect failed:', connectData.error);
                }
            } else if (trelloData.connected) {
                console.log('Trello already connected');
                this.updateTrelloStatus(true, 'Connesso');
            }
        } catch (error) {
            console.warn('Could not auto-connect Trello:', error);
            connectionErrors.push({
                service: 'Trello',
                error: error.message,
                action: 'Verifica le credenziali API di Trello'
            });
        }
        
        console.log('Auto-connect process completed');
        
        // Show error notification if there are connection errors
        if (connectionErrors.length > 0) {
            setTimeout(() => {
                this.showConnectionErrorDialog(connectionErrors);
            }, 2000); // Wait 2 seconds after startup
        }
    }
    
    showConnectionErrorDialog(errors) {
        const modal = document.createElement('div');
        modal.className = 'modal connection-error-modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>⚠️ Errori di Connessione</h3>
                    <button class="close-btn">&times;</button>
                </div>
                <div class="connection-errors">
                    <p>I seguenti servizi non si sono connessi automaticamente all'avvio:</p>
                    ${errors.map(error => `
                        <div class="error-item">
                            <div class="error-service">${error.service}</div>
                            <div class="error-message">${error.error}</div>
                            <div class="error-action">💡 ${error.action}</div>
                        </div>
                    `).join('')}
                    <div class="error-footer">
                        <p>Puoi provare a connetterti manualmente usando i pulsanti nella barra laterale.</p>
                    </div>
                </div>
                <div class="modal-actions">
                    <button class="control-btn primary" onclick="this.closest('.modal').remove()">OK, Capito</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        modal.querySelector('.close-btn').addEventListener('click', () => {
            document.body.removeChild(modal);
        });
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                document.body.removeChild(modal);
            }
        });
    }
    
    updateTeamsStatus(connected, statusText) {
        const statusElement = document.getElementById('teams-connection-status');
        if (statusElement) {
            statusElement.textContent = statusText || (connected ? 'Connesso' : 'Disconnesso');
            statusElement.className = `connection-status ${connected ? 'connected' : 'disconnected'}`;
            
            const connectBtn = document.getElementById('teams-connect-btn');
            const disconnectBtn = document.getElementById('teams-disconnect-btn');
            
            if (connectBtn) connectBtn.style.display = connected ? 'none' : 'inline-block';
            if (disconnectBtn) disconnectBtn.style.display = connected ? 'inline-block' : 'none';
        }
    }

    updateTrelloStatus(connected, statusText) {
        const statusElement = document.getElementById('trello-connection-status');
        if (statusElement) {
            statusElement.textContent = statusText || (connected ? 'Connesso' : 'Disconnesso');
            statusElement.className = `connection-status ${connected ? 'connected' : 'disconnected'}`;
            
            const connectBtn = document.getElementById('trello-connect-btn');
            const disconnectBtn = document.getElementById('trello-disconnect-btn');
            
            if (connectBtn) connectBtn.style.display = connected ? 'none' : 'inline-block';
            if (disconnectBtn) disconnectBtn.style.display = connected ? 'inline-block' : 'none';
        }
    }

    updateTruecallerStatus(connected, statusText) {
        const statusElement = document.getElementById('truecaller-connection-status');
        if (statusElement) {
            statusElement.textContent = statusText || (connected ? 'Connesso' : 'Disconnesso');
            statusElement.className = `connection-status ${connected ? 'connected' : 'disconnected'}`;
            
            const connectBtn = document.getElementById('truecaller-connect-btn');
            const disconnectBtn = document.getElementById('truecaller-disconnect-btn');
            
            if (connectBtn) connectBtn.style.display = connected ? 'none' : 'inline-block';
            if (disconnectBtn) disconnectBtn.style.display = connected ? 'inline-block' : 'none';
        }
    }
    
    // Manual agent processing
    async processMessageWithAgents(messageId) {
        try {
            const message = this.messages.find(msg => msg.id === messageId);
            if (!message) {
                this.showError('Messaggio non trovato');
                return;
            }
            
            this.showNotification('🤖 Elaborazione agenti in corso...', 'info');
            
            const response = await fetch(`${this.apiBaseUrl}/agents/process-message`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messageId: messageId,
                    force: true // Force re-processing even if already processed
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.showNotification('✅ Agenti AI completati!');
                
                // Update message with new agent results
                message.agentResults = result.agentResults;
                
                // Refresh the message display
                this.renderMessages();
                
                // Show agent results modal
                this.showAgentResults(messageId);
            } else {
                this.showError('Errore nell\'elaborazione: ' + (result.error || 'Errore sconosciuto'));
            }
        } catch (error) {
            console.error('Error processing message with agents:', error);
            this.showError('Errore nella comunicazione con il server');
        }
    }

    // Message deletion methods
    async deleteMessage(messageId) {
        if (!confirm('Sei sicuro di voler cancellare questo messaggio?')) {
            return;
        }
        
        try {
            // Remove message from local array
            this.messages = this.messages.filter(msg => msg.id !== messageId);
            this.renderMessages();
            this.showNotification('✅ Messaggio cancellato');
            
            // Delete message via API
            const response = await this.safeApiFetch(`/api/messages/${messageId}`, {
                method: 'DELETE'
            });
            
            const result = await response.json();
            
            if (!response.ok) {
                // Restore message if API call failed
                this.loadMessages();
                alert('Errore nella cancellazione: ' + result.error);
            }
        } catch (error) {
            console.error('Error deleting message:', error);
            // Restore messages on error
            this.loadMessages();
            alert('Errore nella cancellazione del messaggio');
        }
    }
    
    async deleteAllMessages() {
        if (!confirm('Sei sicuro di voler cancellare TUTTI i messaggi? Questa azione non può essere annullata!')) {
            return;
        }
        
        try {
            // Clear messages locally
            this.messages = [];
            this.renderMessages();
            this.showNotification('🗑️ Tutti i messaggi cancellati');
            
            // Delete message via API
            const response = await this.safeApiFetch('/api/messages', {
                method: 'DELETE'
            });
            
            const result = await response.json();
            
            if (!response.ok) {
                alert('Errore nella cancellazione: ' + result.error);
            }
        } catch (error) {
            console.error('Error deleting all messages:', error);
            alert('Errore nella cancellazione dei messaggi');
        }
    }

    showNotification(message) {
        // Simple notification - could be enhanced with proper notification API
        if (Notification.permission === 'granted') {
            new Notification('Unified Inbox', { body: message });
        }
    }

    truncateText(text, maxLength) {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength) + '...';
    }

    // Reply Suggestions methods
    async showReplySuggestions(messageId) {
        try {
            this.currentMessageId = messageId;
            this.selectedSuggestion = null;
            
            // Show loading state
            this.suggestionsList.innerHTML = '<div class="loading">Generando suggerimenti...</div>';
            this.suggestionsModal.classList.remove('hidden');
            
            // Fetch suggestions from API
            const response = await fetch(`${this.apiBaseUrl}/messages/${messageId}/suggestions`);
            const data = await response.json();
            
            if (data.suggestions && data.suggestions.length > 0) {
                this.displaySuggestions(data.suggestions, data.method);
            } else {
                this.suggestionsList.innerHTML = '<div class="loading">Nessun suggerimento disponibile</div>';
            }
            
            this.updateReplyButton();
            
        } catch (error) {
            console.error('Error loading reply suggestions:', error);
            this.suggestionsList.innerHTML = '<div class="loading">Errore nel caricamento dei suggerimenti</div>';
        }
    }

    displaySuggestions(suggestions, method) {
        this.suggestionsList.innerHTML = suggestions.map((suggestion, index) => `
            <div class="suggestion-item" data-index="${index}">
                <div class="suggestion-type">${suggestion.type}</div>
                <div class="suggestion-text">${suggestion.text}</div>
                ${method === 'ai' ? '<div class="suggestion-confidence">AI Generated</div>' : '<div class="suggestion-confidence">Template</div>'}
            </div>
        `).join('');

        // Add click listeners to suggestion items
        document.querySelectorAll('.suggestion-item').forEach(item => {
            item.addEventListener('click', () => {
                // Remove selection from all items
                document.querySelectorAll('.suggestion-item').forEach(i => i.classList.remove('selected'));
                
                // Select this item
                item.classList.add('selected');
                
                // Store selected suggestion
                const index = parseInt(item.dataset.index);
                this.selectedSuggestion = suggestions[index];
                
                // Clear custom reply
                this.customReply.value = this.selectedSuggestion.text;
                
                this.updateReplyButton();
            });
        });
    }

    updateReplyButton() {
        const hasText = this.customReply.value.trim().length > 0;
        this.sendReplyBtn.disabled = !hasText;
        
        if (hasText) {
            this.sendReplyBtn.textContent = 'Invia Risposta';
        } else {
            this.sendReplyBtn.textContent = 'Seleziona un suggerimento';
        }
    }

    async sendSelectedReply() {
        const replyText = this.customReply.value.trim();
        
        if (!replyText || !this.currentMessageId) {
            return;
        }
        
        try {
            this.sendReplyBtn.disabled = true;
            this.sendReplyBtn.textContent = 'Invio in corso...';
            
            const response = await fetch(`${this.apiBaseUrl}/messages/${this.currentMessageId}/reply`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    text: replyText,
                    platform: 'whatsapp' // Default to whatsapp for now
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.showNotification('Risposta inviata con successo!');
                this.suggestionsModal.classList.add('hidden');
                
                // Clear form
                this.customReply.value = '';
                this.selectedSuggestion = null;
                this.currentMessageId = null;
                
                // Reload messages to show the sent reply
                this.loadMessages();
            } else {
                throw new Error(result.error || 'Errore nell\'invio');
            }
            
        } catch (error) {
            console.error('Error sending reply:', error);
            this.showError('Errore nell\'invio della risposta: ' + error.message);
        } finally {
            this.sendReplyBtn.disabled = false;
            this.updateReplyButton();
        }
    }
    
    // Forward message methods
    showForwardOptions(messageId) {
        this.currentMessageId = messageId;
        
        // Find the message
        const message = this.messages.find(msg => msg.id === messageId);
        if (!message) {
            this.showError('Messaggio non trovato');
            return;
        }
        
        // Get forward modal (we'll create it if not exists)
        let forwardModal = document.getElementById('forward-modal');
        if (!forwardModal) {
            this.createForwardModal();
            forwardModal = document.getElementById('forward-modal');
        }
        
        // Update modal content
        const messagePreview = document.getElementById('forward-message-preview');
        messagePreview.innerHTML = `
            <div class="forward-message-info">
                <strong>Da:</strong> ${message.fromName || message.from || 'Sconosciuto'}<br>
                <strong>Piattaforma:</strong> ${message.platform}<br>
                <strong>Data:</strong> ${new Date(message.timestamp).toLocaleString()}<br>
                ${message.subject ? `<strong>Oggetto:</strong> ${message.subject}<br>` : ''}
            </div>
            <div class="forward-message-content">
                ${message.content || 'Nessun contenuto'}
            </div>
        `;
        
        // Show available services
        this.updateForwardServices();
        
        // Show modal
        forwardModal.classList.remove('hidden');
    }
    
    createForwardModal() {
        const modalHTML = `
            <div id="forward-modal" class="modal hidden">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3>Inoltra Messaggio</h3>
                        <span class="modal-close" onclick="window.unifiedInbox.closeForwardModal()">&times;</span>
                    </div>
                    <div class="modal-body">
                        <div id="forward-message-preview" class="forward-preview"></div>
                        
                        <div class="forward-services">
                            <h4>Seleziona servizio di destinazione:</h4>
                            <div id="forward-service-list"></div>
                        </div>
                        
                        <div class="forward-recipient">
                            <label for="forward-recipient-input">Destinatario:</label>
                            <input type="text" id="forward-recipient-input" placeholder="Inserisci destinatario..." />
                        </div>
                        
                        <div class="forward-message">
                            <label for="forward-message-input">Messaggio aggiuntivo (opzionale):</label>
                            <textarea id="forward-message-input" placeholder="Aggiungi un messaggio..."></textarea>
                        </div>
                        
                        <div class="modal-actions">
                            <button id="forward-send-btn" onclick="window.unifiedInbox.sendForward()" disabled>Inoltra</button>
                            <button onclick="window.unifiedInbox.closeForwardModal()">Annulla</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        
        // Add event listeners
        const recipientInput = document.getElementById('forward-recipient-input');
        recipientInput.addEventListener('input', () => this.updateForwardButton());
    }
    
    updateForwardServices() {
        const serviceList = document.getElementById('forward-service-list');
        const services = [
            { id: 'whatsapp', name: 'WhatsApp', available: this.whatsappStatus?.classList.contains('online') },
            { id: 'whatsapp-business', name: 'WhatsApp Business (0383 640606)', available: this.whatsappBusinessStatus?.classList.contains('online') },
            { id: 'gmail', name: 'Gmail', available: this.gmailStatus?.classList.contains('online') },
            { id: 'teams', name: 'Microsoft Teams', available: this.teamsStatus?.classList.contains('online') },
            { id: 'trello', name: 'Trello', available: this.trelloStatus?.classList.contains('connected') }
        ];
        
        serviceList.innerHTML = services.map(service => `
            <div class="service-option ${!service.available ? 'disabled' : ''}" 
                 data-service="${service.id}" 
                 onclick="${service.available ? `window.unifiedInbox.selectForwardService('${service.id}')` : ''}">
                <input type="radio" name="forward-service" value="${service.id}" ${!service.available ? 'disabled' : ''} />
                <label>${service.name}</label>
                <span class="service-status">${service.available ? '✓ Connesso' : '✗ Non connesso'}</span>
            </div>
        `).join('');
    }
    
    selectForwardService(serviceId) {
        // Clear previous selections
        document.querySelectorAll('.service-option').forEach(opt => opt.classList.remove('selected'));
        
        // Select current service
        const selectedOption = document.querySelector(`[data-service="${serviceId}"]`);
        selectedOption.classList.add('selected');
        
        // Update radio button
        const radio = selectedOption.querySelector('input[type="radio"]');
        radio.checked = true;
        
        this.selectedForwardService = serviceId;
        this.updateForwardButton();
    }
    
    updateForwardButton() {
        const recipientValue = document.getElementById('forward-recipient-input')?.value.trim();
        const hasService = !!this.selectedForwardService;
        const hasRecipient = recipientValue && recipientValue.length > 0;
        
        const forwardBtn = document.getElementById('forward-send-btn');
        if (forwardBtn) {
            forwardBtn.disabled = !(hasService && hasRecipient);
        }
    }
    
    async sendForward() {
        const recipient = document.getElementById('forward-recipient-input').value.trim();
        const additionalMessage = document.getElementById('forward-message-input').value.trim();
        
        if (!this.selectedForwardService || !recipient) {
            this.showError('Seleziona un servizio e inserisci il destinatario');
            return;
        }
        
        const forwardBtn = document.getElementById('forward-send-btn');
        forwardBtn.disabled = true;
        forwardBtn.textContent = 'Inoltrando...';
        
        try {
            const response = await fetch(`${this.apiBaseUrl}/messages/${this.currentMessageId}/forward`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    service: this.selectedForwardService,
                    recipient: recipient,
                    additionalMessage: additionalMessage
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.showNotification('Messaggio inoltrato con successo!');
                this.closeForwardModal();
            } else {
                throw new Error(result.error || 'Errore nell\'inoltrare il messaggio');
            }
            
        } catch (error) {
            console.error('Error forwarding message:', error);
            this.showError('Errore nell\'inoltrare il messaggio: ' + error.message);
        } finally {
            forwardBtn.disabled = false;
            forwardBtn.textContent = 'Inoltra';
        }
    }
    
    closeForwardModal() {
        const forwardModal = document.getElementById('forward-modal');
        if (forwardModal) {
            forwardModal.classList.add('hidden');
        }
        
        // Reset form
        this.selectedForwardService = null;
        this.currentMessageId = null;
        
        const recipientInput = document.getElementById('forward-recipient-input');
        const messageInput = document.getElementById('forward-message-input');
        
        if (recipientInput) recipientInput.value = '';
        if (messageInput) messageInput.value = '';
        
        // Clear service selection
        document.querySelectorAll('.service-option').forEach(opt => opt.classList.remove('selected'));
        document.querySelectorAll('input[name="forward-service"]').forEach(radio => radio.checked = false);
    }
    
    // Agent-related methods
    async loadAgents() {
        try {
            const response = await fetch(`${this.apiBaseUrl}/agents`);
            this.agents = await response.json();
            this.renderAgentStatus();
        } catch (error) {
            console.error('Error loading agents:', error);
        }
    }
    
    renderAgentStatus() {
        if (!this.agentList) return;
        
        this.agentList.innerHTML = this.agents.map(agent => `
            <div class="agent-item">
                <span class="agent-name">${agent.name}</span>
                <div class="agent-toggle ${agent.enabled ? 'active' : ''}" 
                     data-agent="${agent.name}" 
                     onclick="window.unifiedInbox.toggleAgent('${agent.name}', ${!agent.enabled})">
                </div>
            </div>
        `).join('');
    }
    
    async toggleAgent(agentName, enable) {
        try {
            const endpoint = enable ? 'enable' : 'disable';
            const response = await fetch(`${this.apiBaseUrl}/agents/${agentName}/${endpoint}`, { method: 'POST' });
            const result = await response.json();
            
            if (result.success) {
                await this.loadAgents();
                this.showNotification(`Agente ${agentName} ${enable ? 'abilitato' : 'disabilitato'}`);
            }
        } catch (error) {
            console.error('Error toggling agent:', error.message || error);
        }
    }
    
    switchView(view) {
        this.currentViewType = view;
        
        // Update active navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        // Hide all special views first
        this.messageList.classList.add('hidden');
        this.agentDashboard.classList.add('hidden');
        if (this.contactsView) this.contactsView.classList.add('hidden');
        if (this.conversationsView) this.conversationsView.classList.add('hidden');
        if (this.logsView) this.logsView.classList.add('hidden');
        
        if (view === 'agents') {
            document.querySelector('[data-view="agents"]').classList.add('active');
            this.currentView.textContent = 'Dashboard Agenti AI';
            this.agentDashboard.classList.remove('hidden');
            this.loadAgentDashboard();
        } else if (view === 'contacts') {
            document.querySelector('[data-view="contacts"]').classList.add('active');
            this.currentView.textContent = 'Rubrica Contatti';
            if (this.contactsView) {
                this.contactsView.classList.remove('hidden');
                this.loadContacts();
            }
        } else if (view === 'conversations') {
            document.querySelector('[data-view="conversations"]').classList.add('active');
            this.currentView.textContent = 'Conversazioni';
            if (this.conversationsView) {
                this.conversationsView.classList.remove('hidden');
                this.loadConversations();
            }
        } else if (view === 'logs') {
            document.querySelector('[data-view="logs"]').classList.add('active');
            this.currentView.textContent = 'Console Log';
            if (this.logsView) {
                this.logsView.classList.remove('hidden');
                this.updateLogsDisplay();
            }
        } else {
            // Return to messages view
            document.querySelector('[data-platform="all"]')?.classList.add('active');
            this.currentView.textContent = 'Tutti i Messaggi';
            this.messageList.classList.remove('hidden');
        }
    }
    
    async loadAgentDashboard() {
        try {
            const [agentsResponse, statsResponse, healthResponse] = await Promise.all([
                fetch(`${this.apiBaseUrl}/agents`),
                fetch(`${this.apiBaseUrl}/agents/stats`),
                fetch(`${this.apiBaseUrl}/agents/health`)
            ]);
            
            const agents = await agentsResponse.json();
            const stats = await statsResponse.json();
            const health = await healthResponse.json();
            
            this.renderAgentDashboard(agents, stats, health);
        } catch (error) {
            console.error('Error loading agent dashboard:', error.message || error);
        }
    }
    
    renderAgentDashboard(agents, stats, health) {
        // Agent Overview
        const overviewHtml = agents.map(agent => `
            <div class="agent-card">
                <div class="agent-card-header">
                    <span class="agent-card-name">${agent.name}</span>
                    <span class="agent-status-badge ${agent.enabled ? 'enabled' : 'disabled'}">
                        ${agent.enabled ? 'Abilitato' : 'Disabilitato'}
                    </span>
                </div>
                <div class="agent-stats">
                    <div class="stat-item">
                        <div class="stat-value">${agent.stats?.processed || 0}</div>
                        <div class="stat-label">Elaborati</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${agent.stats?.successful || 0}</div>
                        <div class="stat-label">Successi</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${agent.stats?.successRate || '0%'}</div>
                        <div class="stat-label">Tasso Successo</div>
                    </div>
                </div>
            </div>
        `).join('');
        
        document.getElementById('agent-overview').innerHTML = overviewHtml;
        
        // Processing Stats
        const statsHtml = `
            <div class="stat-item">
                <div class="stat-value">${health.totalProcessed || 0}</div>
                <div class="stat-label">Totale Messaggi Elaborati</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${health.totalSuccessful || 0}</div>
                <div class="stat-label">Elaborati con Successo</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${Object.keys(agents.filter(a => a.enabled)).length}</div>
                <div class="stat-label">Agenti Attivi</div>
            </div>
        `;
        
        document.getElementById('processing-stats').innerHTML = statsHtml;
        
        // Agent Controls
        const controlsHtml = agents.map(agent => `
            <button class="control-button ${agent.enabled ? 'danger' : 'primary'}" 
                    onclick="window.unifiedInbox.toggleAgent('${agent.name}', ${!agent.enabled})">
                ${agent.enabled ? 'Disabilita' : 'Abilita'} ${agent.name}
            </button>
        `).join('');
        
        document.getElementById('agent-controls').innerHTML = controlsHtml;
        
        // Recent Activity (placeholder)
        document.getElementById('recent-activity').innerHTML = '<div class="activity-item">Dashboard caricato con successo</div>';
    }
    
    handleAgentResult(data) {
        const { agent, messageId, result } = data;
        
        if (!this.agentResults.has(messageId)) {
            this.agentResults.set(messageId, {});
        }
        
        this.agentResults.get(messageId)[agent] = result;
        
        // Update message in UI if visible
        const messageElement = document.querySelector(`[data-message-id="${messageId}"]`);
        if (messageElement && !messageElement.querySelector('.message-ai-badge')) {
            const headerInfo = messageElement.querySelector('.message-header-info');
            const aiBadge = document.createElement('span');
            aiBadge.className = 'message-ai-badge';
            aiBadge.textContent = '🤖 AI';
            aiBadge.onclick = (e) => {
                e.stopPropagation();
                this.showAgentResults(messageId);
            };
            headerInfo.insertBefore(aiBadge, headerInfo.querySelector('.message-time'));
        }
    }
    
    handleAutoReplySent(data) {
        if (data.success) {
            this.showNotification('Risposta automatica inviata con successo');
        } else {
            this.showNotification(`Risposta automatica fallita: ${data.error}`, 'error');
        }
    }
    
    showAgentResults(messageId) {
        const message = this.messages.find(m => m.id === messageId);
        const results = message?.agentResults || this.agentResults.get(messageId);
        
        if (!results || Object.keys(results).length === 0) {
            alert('No agent results available for this message');
            return;
        }
        
        const modalBody = document.querySelector('#agent-modal .agent-results');
        modalBody.innerHTML = this.createAgentResultsHTML(results);
        
        this.agentModal.classList.remove('hidden');
    }
    
    createAgentResultsHTML(results) {
        return Object.entries(results).map(([agentName, result]) => {
            if (result.error) {
                return `
                    <div class="result-section">
                        <h4>${agentName} - Errore</h4>
                        <div class="result-content">${result.error}</div>
                    </div>
                `;
            }
            
            let content = '';
            
            switch (agentName) {
                case 'MessageClassification':
                    content = `
                        <div class="result-content">
                            <div><strong>Category:</strong> <span class="tag">${result.category}</span></div>
                            <div><strong>Confidence:</strong> ${(result.confidence * 100).toFixed(1)}%</div>
                            <div class="confidence-bar">
                                <div class="confidence-fill" style="width: ${result.confidence * 100}%"></div>
                            </div>
                            ${result.matchedKeywords.length > 0 ? `<div><strong>Keywords:</strong> ${result.matchedKeywords.join(', ')}</div>` : ''}
                        </div>
                    `;
                    break;
                    
                case 'SentimentAnalysis':
                    content = `
                        <div class="result-content">
                            <div><strong>Sentiment:</strong> <span class="sentiment-${result.sentiment.toLowerCase()}">${result.sentiment}</span></div>
                            <div><strong>Confidence:</strong> ${(result.confidence * 100).toFixed(1)}%</div>
                            <div class="confidence-bar">
                                <div class="confidence-fill" style="width: ${result.confidence * 100}%"></div>
                            </div>
                        </div>
                    `;
                    break;
                    
                case 'TaskExtraction':
                    if (result.tasks && result.tasks.length > 0) {
                        content = `
                            <div class="result-content">
                                <div><strong>Tasks Found:</strong> ${result.tasks.length}</div>
                                ${result.tasks.map(task => `
                                    <div style="margin: 0.5rem 0; padding: 0.5rem; background: white; border-radius: 4px;">
                                        <div><strong>${task.type}:</strong> ${task.content}</div>
                                        <div><span class="tag priority-${task.priority}">${task.priority} priority</span></div>
                                        ${task.timeInfo ? `<div><small>Time: ${task.timeInfo.parsed ? new Date(task.timeInfo.parsed).toLocaleString() : 'Various references'}</small></div>` : ''}
                                    </div>
                                `).join('')}
                            </div>
                        `;
                    } else {
                        content = '<div class="result-content">No tasks found</div>';
                    }
                    break;
                    
                case 'AutoReply':
                    if (result.sent) {
                        content = `
                            <div class="result-content">
                                <div><strong>Status:</strong> <span style="color: green;">Reply Sent</span></div>
                                <div><strong>Rule:</strong> ${result.rule}</div>
                                <div><strong>Template:</strong> ${result.template}</div>
                                <div><strong>Platform:</strong> ${result.platform}</div>
                            </div>
                        `;
                    } else {
                        content = `
                            <div class="result-content">
                                <div><strong>Status:</strong> No auto-reply sent</div>
                                <div><strong>Reason:</strong> ${result.reason}</div>
                            </div>
                        `;
                    }
                    break;
                    
                default:
                    content = `<div class="result-content">${JSON.stringify(result, null, 2)}</div>`;
            }
            
            return `
                <div class="result-section">
                    <h4>${agentName}</h4>
                    ${content}
                </div>
            `;
        }).join('');
    }
    
    createAgentPreview(results) {
        const previews = [];
        
        if (results.MessageClassification) {
            previews.push(`<span class="tag">${results.MessageClassification.category}</span>`);
        }
        
        if (results.SentimentAnalysis) {
            previews.push(`<span class="sentiment-${results.SentimentAnalysis.sentiment.toLowerCase()}">${results.SentimentAnalysis.sentiment}</span>`);
        }
        
        if (results.TaskExtraction && results.TaskExtraction.tasks.length > 0) {
            previews.push(`<span class="tag">${results.TaskExtraction.tasks.length} tasks</span>`);
        }
        
        return previews.length > 0 ? `<div style="margin-top: 0.5rem; font-size: 0.8rem;">${previews.join(' ')}</div>` : '';
    }
    
    async loadConversations() {
        if (!this.conversationsList) return;
        
        try {
            this.conversationsList.innerHTML = '<div class="loading">Caricamento conversazioni...</div>';
            
            const response = await fetch(`${this.apiBaseUrl}/conversations`);
            const conversations = await response.json();
            this.conversations = conversations;
            
            if (conversations.length === 0) {
                this.conversationsList.innerHTML = '<div class="loading">Nessuna conversazione trovata</div>';
                return;
            }
            
            this.conversationsList.innerHTML = conversations
                .map(conversation => this.createConversationHTML(conversation))
                .join('');
                
            // Add click listeners
            document.querySelectorAll('.conversation-item').forEach(item => {
                item.addEventListener('click', () => {
                    const conversationId = item.dataset.conversationId;
                    this.viewConversation(conversationId);
                });
            });
        } catch (error) {
            console.error('Error loading conversations:', error);
            this.conversationsList.innerHTML = `
                <div class="error-message">
                    <p>Errore nel caricamento delle conversazioni:</p>
                    <p>${error.message}</p>
                    <button onclick="window.unifiedInbox.loadConversations()" class="control-btn">Riprova</button>
                </div>
            `;
        }
    }
    
    createConversationHTML(conversation) {
        const time = new Date(conversation.last_message_time).toLocaleString('it-IT');
        const platform = conversation.platform.charAt(0).toUpperCase() + conversation.platform.slice(1);
        
        return `
            <div class="conversation-item" data-conversation-id="${conversation.id}">
                <div class="conversation-header">
                    <div class="conversation-title">${conversation.title || `${platform} con ${conversation.participant_name || conversation.participant}`}</div>
                    <div class="conversation-time">${time}</div>
                </div>
                <div class="conversation-info">
                    <span class="conversation-platform">${platform}</span>
                    <span class="conversation-participant">${conversation.participant_name || conversation.participant}</span>
                    <span class="conversation-count">${conversation.message_count} messaggi</span>
                </div>
            </div>
        `;
    }
    
    async viewConversation(conversationId) {
        try {
            const response = await fetch(`${this.apiBaseUrl}/conversations/${conversationId}/messages`);
            const messages = await response.json();
            
            const conversation = this.conversations.find(c => c.id === conversationId);
            
            // Show conversation in a modal or dedicated view
            this.showConversationDetail(conversation, messages);
        } catch (error) {
            console.error('Error loading conversation messages:', error);
            this.showError('Errore nel caricamento della conversazione');
        }
    }
    
    showConversationDetail(conversation, messages) {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content conversation-modal">
                <div class="modal-header">
                    <h3>${conversation.title}</h3>
                    <button class="close-btn">&times;</button>
                </div>
                <div class="conversation-detail">
                    <div class="conversation-meta">
                        <span class="platform-badge">${conversation.platform}</span>
                        <span class="participant-info">${conversation.participant_name || conversation.participant}</span>
                        <span class="message-count">${messages.length} messaggi</span>
                    </div>
                    <div class="conversation-messages">
                        ${messages.map(msg => `
                            <div class="conversation-message ${msg.fromMe ? 'sent' : 'received'}">
                                <div class="message-time">${new Date(msg.timestamp).toLocaleString('it-IT')}</div>
                                <div class="message-content">${msg.content || msg.body}</div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        modal.querySelector('.close-btn').addEventListener('click', () => {
            document.body.removeChild(modal);
        });
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                document.body.removeChild(modal);
            }
        });
    }

    async loadContacts() {
        if (!this.contactsList) return;
        
        try {
            this.contactsList.innerHTML = '<div class="loading">Caricamento contatti...</div>';
            
            // Load contacts from all available sources
            const contactSources = [];
            
            // WhatsApp contacts (if connected)
            if (this.whatsappStatus?.classList.contains('online')) {
                try {
                    const waResponse = await fetch(`${this.apiBaseUrl}/whatsapp/contacts`);
                    const waData = await waResponse.json();
                    if (waData.contacts) {
                        contactSources.push(...waData.contacts.map(contact => ({
                            ...contact,
                            source: 'whatsapp'
                        })));
                    }
                } catch (error) {
                    console.warn('Could not load WhatsApp contacts:', error);
                }
            }
            
            // Gmail contacts (if connected)
            if (this.gmailStatus?.classList.contains('online')) {
                try {
                    const gmailResponse = await fetch(`${this.apiBaseUrl}/gmail/contacts`);
                    const gmailData = await gmailResponse.json();
                    if (gmailData.contacts) {
                        contactSources.push(...gmailData.contacts.map(contact => ({
                            ...contact,
                            source: 'gmail'
                        })));
                    }
                } catch (error) {
                    console.warn('Could not load Gmail contacts:', error);
                }
            }
            
            // Teams contacts (if connected)
            if (this.teamsStatus?.classList.contains('online')) {
                try {
                    const teamsResponse = await fetch(`${this.apiBaseUrl}/teams/contacts`);
                    const teamsData = await teamsResponse.json();
                    if (teamsData.contacts) {
                        contactSources.push(...teamsData.contacts.map(contact => ({
                            ...contact,
                            source: 'teams'
                        })));
                    }
                } catch (error) {
                    console.warn('Could not load Teams contacts:', error);
                }
            }
            
            if (contactSources.length === 0) {
                this.contactsList.innerHTML = `
                    <div class="empty-state">
                        <p>Nessun contatto disponibile</p>
                        <p>Connetti un servizio per vedere i tuoi contatti</p>
                    </div>
                `;
                return;
            }
            
            // Remove duplicates based on name/email/phone
            const uniqueContacts = this.removeDuplicateContacts(contactSources);
            
            // Sort alphabetically
            uniqueContacts.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
            
            this.renderContacts(uniqueContacts);
            
        } catch (error) {
            console.error('Error loading contacts:', error);
            this.contactsList.innerHTML = `
                <div class="error-state">
                    <p>Errore nel caricamento dei contatti</p>
                    <button onclick="window.unifiedInbox.loadContacts()" class="control-btn">Riprova</button>
                </div>
            `;
        }
    }
    
    removeDuplicateContacts(contacts) {
        const seen = new Set();
        const unique = [];
        
        for (const contact of contacts) {
            // Create a key based on name, email, or phone
            const key = (contact.name?.toLowerCase() || 
                        contact.email?.toLowerCase() || 
                        contact.phone || 
                        contact.id || '').trim();
            
            if (key && !seen.has(key)) {
                seen.add(key);
                unique.push(contact);
            }
        }
        
        return unique;
    }
    
    renderContacts(contacts) {
        const contactsHtml = contacts.map(contact => `
            <div class="contact-item" data-contact-id="${contact.id}">
                <div class="contact-avatar">
                    ${this.getContactInitials(contact.name || 'U')}
                </div>
                <div class="contact-info">
                    <div class="contact-name">${contact.name || 'Nome sconosciuto'}</div>
                    <div class="contact-details">
                        ${contact.email ? `<span class="contact-email">📧 ${contact.email}</span>` : ''}
                        ${contact.phone ? `<span class="contact-phone">📞 ${contact.phone}</span>` : ''}
                    </div>
                    <div class="contact-source">
                        <span class="source-badge ${contact.source}">${this.getSourceIcon(contact.source)} ${contact.source}</span>
                    </div>
                </div>
                <div class="contact-actions">
                    <button class="contact-message-btn" onclick="window.unifiedInbox.startConversation('${contact.id}', '${contact.source}')" title="Invia messaggio">💬</button>
                </div>
            </div>
        `).join('');
        
        this.contactsList.innerHTML = contactsHtml;
    }
    
    getContactInitials(name) {
        return name.split(' ')
            .map(word => word.charAt(0))
            .slice(0, 2)
            .join('')
            .toUpperCase();
    }
    
    getSourceIcon(source) {
        switch (source) {
            case 'whatsapp': return '💬';
            case 'gmail': return '📧';
            case 'teams': return '👥';
            default: return '👤';
        }
    }
    
    startConversation(contactId, source) {
        // Switch to compose modal with the contact pre-filled
        this.showComposeModal();
        
        // Pre-fill the recipient based on source
        const recipientField = document.getElementById('recipient');
        if (recipientField) {
            recipientField.value = contactId;
        }
        
        // Set the platform
        if (this.platformSelect) {
            this.platformSelect.value = source;
            this.updateComposeForm();
        }
    }
    
    // Log management methods
    updateLogsDisplay() {
        if (!this.logsContainer) return;
        
        const filteredLogs = this.filterLogsByLevel(this.logs, this.currentLogLevel);
        
        if (filteredLogs.length === 0) {
            this.logsContainer.innerHTML = '<div class="log-entry"><span class="log-message">Nessun log disponibile</span></div>';
            return;
        }
        
        const logsHtml = filteredLogs
            .slice(-200) // Show only last 200 logs for performance
            .map(log => this.createLogEntryHTML(log))
            .join('');
            
        this.logsContainer.innerHTML = logsHtml;
        
        // Auto-scroll to bottom
        this.logsContainer.scrollTop = this.logsContainer.scrollHeight;
    }
    
    filterLogsByLevel(logs, level) {
        const levelPriority = {
            'error': 4,
            'warn': 3,
            'info': 2,
            'log': 1,
            'debug': 0
        };
        
        if (level === 'all') return logs;
        
        const minLevel = levelPriority[level] || 0;
        
        return logs.filter(log => {
            const logLevel = levelPriority[log.level] || 1;
            return logLevel >= minLevel;
        });
    }
    
    createLogEntryHTML(log) {
        const time = log.timestamp.toLocaleTimeString('it-IT', { 
            hour12: false,
            hour: '2-digit',
            minute: '2-digit', 
            second: '2-digit',
            fractionalSecondDigits: 3
        });
        
        const levelClass = `log-level ${log.level}`;
        const message = log.message.length > 500 
            ? log.message.substring(0, 500) + '...'
            : log.message;
            
        return `
            <div class="log-entry" data-level="${log.level}">
                <span class="log-time">${time}</span>
                <span class="${levelClass}">${log.level.toUpperCase()}</span>
                <span class="log-message">${this.escapeHtml(message)}</span>
            </div>
        `;
    }
    
    clearLogs() {
        if (confirm('Sei sicuro di voler cancellare tutti i log?')) {
            this.logs = [];
            this.updateLogsDisplay();
            console.info('🗑️ Log cancellati dall\'utente');
        }
    }
    
    exportLogs() {
        try {
            const logData = {
                exportDate: new Date().toISOString(),
                totalLogs: this.logs.length,
                logs: this.logs.map(log => ({
                    timestamp: log.timestamp.toISOString(),
                    level: log.level,
                    message: log.message
                }))
            };
            
            const blob = new Blob([JSON.stringify(logData, null, 2)], {
                type: 'application/json'
            });
            
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `console-logs-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            console.info(`📁 Log esportati: ${this.logs.length} entries`);
        } catch (error) {
            console.error('Errore nell\'esportazione dei log:', error);
            alert('Errore nell\'esportazione dei log');
        }
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Sound notification methods
    generateTone(frequency, volume, duration) {
        return async function() {
            try {
                const audioContext = new (window.AudioContext || window.webkitAudioContext)();
                
                if (audioContext.state === 'suspended') {
                    await audioContext.resume();
                }
                
                const oscillator = audioContext.createOscillator();
                const gainNode = audioContext.createGain();
                
                oscillator.connect(gainNode);
                gainNode.connect(audioContext.destination);
                
                oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
                oscillator.type = 'sine';
                
                gainNode.gain.setValueAtTime(0, audioContext.currentTime);
                gainNode.gain.linearRampToValueAtTime(volume, audioContext.currentTime + 0.01);
                gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);
                
                oscillator.start(audioContext.currentTime);
                oscillator.stop(audioContext.currentTime + duration);
                
                // Clean up after the tone finishes
                setTimeout(() => {
                    audioContext.close();
                }, (duration + 0.1) * 1000);
                
            } catch (error) {
                console.warn('Could not generate tone:', error);
            }
        };
    }
    
    playNotificationSound(service, isUrgent = false) {
        if (!this.soundEnabled) return;
        
        try {
            const soundKey = isUrgent ? 'urgent' : 'normal';
            const serviceKey = service || 'default';
            const soundFunction = this.soundMap[serviceKey]?.[soundKey] || this.soundMap.default[soundKey];
            
            if (soundFunction) {
                soundFunction();
                console.log(`Played ${soundKey} sound for ${serviceKey}`);
            }
        } catch (error) {
            console.warn('Could not play notification sound:', error);
        }
    }
    
    determineMessageUrgency(message, agentResults = null) {
        // Check agent classification results first
        if (agentResults && agentResults.MessageClassification) {
            const category = agentResults.MessageClassification.category;
            if (category === 'URGENT' || category === 'EMERGENCY') {
                return true;
            }
        }
        
        // Check message content for urgent keywords
        const content = (message.content || '').toLowerCase();
        const subject = (message.subject || '').toLowerCase();
        const fullText = `${subject} ${content}`.trim();
        
        const urgentKeywords = [
            'urgent', 'urgente', 'emergency', 'emergenza', 'asap', 'importante',
            'critico', 'critical', 'help', 'aiuto', 'problema', 'issue',
            'scadenza', 'deadline', 'subito', 'immediately', 'now'
        ];
        
        return urgentKeywords.some(keyword => fullText.includes(keyword));
    }
    
    // Enhanced message processing with sound notifications
    onNewMessage(message) {
        console.log('New message received:', message);
        
        // Check if message is from the last 30 seconds (to avoid playing sounds for old messages)
        const messageTime = new Date(message.timestamp);
        const now = new Date();
        const timeDiff = now - messageTime;
        const isRecentMessage = timeDiff < 30000; // 30 seconds
        
        if (isRecentMessage && !message.fromMe) {
            // Process through agents to get classification
            this.processMessageForSound(message);
        }
        
        // Add to message list
        this.messages.unshift(message);
        this.renderMessages();
    }
    
    async processMessageForSound(message) {
        try {
            // Quick local urgency check first
            const localUrgency = this.determineMessageUrgency(message);
            
            // Play immediate sound based on local analysis
            this.playNotificationSound(message.platform, localUrgency);
            
            // Also trigger browser notification if available
            this.showBrowserNotification(message, localUrgency);
            
        } catch (error) {
            console.error('Error processing message for sound:', error);
        }
    }
    
    showBrowserNotification(message, isUrgent) {
        if (!('Notification' in window) || Notification.permission !== 'granted') {
            return;
        }
        
        const title = isUrgent ? '🚨 Messaggio Urgente' : '📩 Nuovo Messaggio';
        const sender = message.fromName || message.from || 'Mittente sconosciuto';
        const platform = message.platform.charAt(0).toUpperCase() + message.platform.slice(1);
        const preview = this.truncateText(message.content || '', 100);
        
        const notification = new Notification(title, {
            body: `Da: ${sender} (${platform})\n${preview}`,
            icon: this.getServiceIcon(message.platform),
            tag: message.id, // Prevents duplicate notifications
            requireInteraction: isUrgent
        });
        
        notification.onclick = () => {
            window.focus();
            this.showMessageDetail(message);
            notification.close();
        };
        
        // Auto-close after 5 seconds for normal messages, 10 for urgent
        setTimeout(() => {
            notification.close();
        }, isUrgent ? 10000 : 5000);
    }
    
    getServiceIcon(service) {
        const icons = {
            whatsapp: '💬',
            gmail: '📧', 
            outlook: '📧',
            teams: '👥',
            trello: '📋'
        };
        return icons[service] || '📩';
    }
    
    toggleSoundNotifications() {
        this.soundEnabled = !this.soundEnabled;
        localStorage.setItem('soundEnabled', this.soundEnabled.toString());
        
        const statusText = this.soundEnabled ? 'attivati' : 'disattivati';
        this.showNotification(`Suoni di notifica ${statusText}`);
        
        // Play test sound if enabling
        if (this.soundEnabled) {
            this.playNotificationSound('default', false);
        }
        
        this.updateSoundToggleUI();
    }

    createMockSocket() {
        return {
            on: () => {},
            emit: () => {},
            connected: false,
            disconnect: () => {}
        };
    }

    // Helper method to handle API calls in Firebase mode
    async safeApiFetch(url, options = {}) {
        if (this.isProduction) {
            // Return mock responses for Firebase mode
            return this.getMockApiResponse(url, options);
        }
        
        // Normal fetch for local development
        return fetch(url, options);
    }

    getMockApiResponse(url, options) {
        // Simulate API delays
        const delay = () => new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 500));
        
        // Mock different endpoints
        if (url.includes('/api/messages') && options.method === 'DELETE') {
            return delay().then(() => ({
                ok: true,
                json: () => Promise.resolve({ success: true, message: 'Messages deleted' })
            }));
        }
        
        if (url.includes('/api/agents/process-message')) {
            return delay().then(() => ({
                ok: true, 
                json: () => Promise.resolve({
                    success: true,
                    results: this.generateDemoAgentResults({ platform: 'whatsapp', content: 'Test message' })
                })
            }));
        }
        
        // Default mock response
        return delay().then(() => ({
            ok: false,
            status: 503,
            json: () => Promise.resolve({ 
                error: 'Servizio non disponibile in modalità Firebase',
                message: 'Questa funzione richiede il server locale'
            })
        }));
    }
    
    updateSoundToggleUI() {
        const soundToggle = document.getElementById('sound-toggle');
        if (soundToggle) {
            soundToggle.textContent = this.soundEnabled ? '🔊 Suoni On' : '🔇 Suoni Off';
            soundToggle.classList.toggle('active', this.soundEnabled);
        }
    }
}

// Make instance globally accessible
let unifiedInboxInstance;

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // Request notification permission
    if ('Notification' in window) {
        Notification.requestPermission();
    }
    
    // Initialize the app
    unifiedInboxInstance = new UnifiedInbox();
    window.unifiedInbox = unifiedInboxInstance; // Make globally accessible
    
    // Debug: verifica che l'istanza sia caricata correttamente
    console.log('UnifiedInbox loaded:', window.unifiedInbox);
    console.log('deleteMessage function:', typeof window.unifiedInbox.deleteMessage);
});

