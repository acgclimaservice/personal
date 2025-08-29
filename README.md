# Unified Inbox with AI Agents

An intelligent unified messaging platform that combines WhatsApp and Outlook messages with AI-powered agent processing.

## Features

- **Multi-Platform Support**: WhatsApp and Outlook integration
- **AI Agent Processing**: Intelligent message analysis and automation
- **Real-time Messaging**: Live updates via WebSocket
- **Message History**: SQLite database for message storage
- **Modern UI**: Clean, responsive web interface with AI insights
- **QR Code Authentication**: Easy WhatsApp Web setup

### AI Agents

1. **Message Classification Agent**: Automatically categorizes messages (Urgent, Work, Personal, Spam, etc.)
2. **Sentiment Analysis Agent**: Analyzes the emotional tone of messages
3. **Task Extraction Agent**: Identifies and extracts actionable tasks, meetings, and deadlines
4. **Auto-Reply Agent**: Sends intelligent automatic responses based on context and rules

## Setup

### 1. Install Dependencies
```bash
npm install
```

**Required Dependencies:**
- `express` - Web server framework
- `socket.io` - Real-time communication
- `whatsapp-web.js` - WhatsApp Web API
- `qrcode-terminal` - QR code display
- `sqlite3` - Database storage
- `cors` - Cross-origin requests
- `dotenv` - Environment variables
- `googleapis` - Google APIs integration
- `@azure/msal-node` - Azure authentication (optional)
- `@microsoft/microsoft-graph-client` - Microsoft Graph API (optional)
- `node-fetch` - HTTP requests

**Development Dependencies:**
- `nodemon` - Auto-restart server during development

To install individual dependencies:
```bash
npm install express socket.io whatsapp-web.js qrcode-terminal sqlite3 cors dotenv googleapis
npm install --save-dev nodemon
```

### 2. Environment Configuration
Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

Edit `.env` with your Azure credentials:
- `AZURE_CLIENT_ID`: Your Azure App Registration Client ID
- `AZURE_CLIENT_SECRET`: Your Azure App Client Secret
- `AZURE_TENANT_ID`: Your Azure Tenant ID

### 3. Azure Setup (for Outlook)
1. Register an application in Azure Active Directory
2. Add these API permissions:
   - `Mail.Read`
   - `Mail.Send`
   - `User.Read`
3. Generate a client secret
4. Configure the credentials in `.env`

### 4. Run the Application

#### Development Mode
```bash
npm run dev
```

#### Production Mode
```bash
npm start
```

#### Frontend Only (for development)
```bash
npm run frontend
```

## Usage

1. **Start the server**: `npm run dev`
2. **Open browser**: Navigate to `http://localhost:3000`
3. **WhatsApp Setup**: Scan the QR code displayed in the sidebar
4. **Outlook Setup**: Ensure Azure credentials are configured
5. **AI Agents**: 
   - Click "🤖 AI Agents" to access the agent dashboard
   - Enable/disable agents as needed
   - View processing statistics and agent logs
6. **Send Messages**: Use the compose button to send messages
7. **View Messages**: 
   - Switch between platforms using the sidebar
   - Messages show AI analysis results with 🤖 badges
   - Click AI badges to view detailed agent results

## Architecture

- **Backend**: Node.js + Express + Socket.io
- **Frontend**: Vanilla JavaScript + HTML/CSS
- **Database**: SQLite for message storage
- **Real-time**: WebSocket for live updates

## File Structure

```
unified-inbox/
├── backend/
│   ├── server.js          # Main server file
│   ├── agents/            # AI Agents
│   │   ├── baseAgent.js   # Base agent class
│   │   ├── agentManager.js # Agent orchestration
│   │   ├── messageClassificationAgent.js
│   │   ├── sentimentAnalysisAgent.js
│   │   ├── taskExtractionAgent.js
│   │   └── autoReplyAgent.js
│   ├── connectors/
│   │   ├── whatsapp.js    # WhatsApp integration
│   │   └── outlook.js     # Outlook integration
│   └── services/
│       ├── dbService.js   # Database operations
│       └── messageService.js # Message handling
├── frontend/
│   ├── index.html         # Main UI with agent dashboard
│   ├── style.css         # Styles including agent UI
│   └── script.js         # Frontend logic with agent controls
├── data/                 # SQLite database
├── package.json
└── .env                  # Configuration
```

## API Endpoints

### Messages
- `GET /api/messages` - Get all messages
- `POST /api/send-message` - Send a message
- `GET /api/whatsapp/qr` - Get WhatsApp QR code

### AI Agents
- `GET /api/agents` - Get all agents status
- `POST /api/agents/:name/enable` - Enable an agent
- `POST /api/agents/:name/disable` - Disable an agent
- `GET /api/agents/:name/logs` - Get agent logs
- `GET /api/agents/stats` - Get processing statistics
- `GET /api/agents/health` - Get agent health status

## Socket Events

### Messaging
- `new-message` - New message received (with AI analysis)
- `whatsapp-qr` - WhatsApp QR code updated
- `whatsapp-ready` - WhatsApp client authenticated

### AI Agents
- `agent-result` - AI agent processing result
- `auto-reply-request` - Request to send auto-reply
- `auto-reply-sent` - Auto-reply sent confirmation

## Troubleshooting

### Dependencies Issues
- **Module not found errors**: Run `npm install` to install missing dependencies
- **Node.js version**: Ensure Node.js 16.0.0 or higher is installed
- **Permission errors**: Run terminal as administrator on Windows

### WhatsApp Issues
- Ensure QR code is scanned within the time limit
- Check console for authentication errors
- Click "Disconnetti" then "Connetti" to regenerate QR code
- Phone numbers appear in correct format (+39 3393343101)

### Gmail Issues (currently disabled)
- Gmail integration requires Google API credentials
- See `.env.example` for required environment variables
- Currently disabled to prevent server crashes

### Outlook Issues
- Verify Azure credentials are correct
- Check Azure app permissions
- Ensure tenant ID is valid
- Currently disabled until Azure credentials are configured

### Database Issues
- Ensure `data/` directory exists
- Check file permissions for SQLite database
- Verify Node.js has write access to the project directory

### Server Issues
- **Port already in use**: Kill process on port 3000 or change PORT in .env
- **Server crashes**: Check all dependencies are installed with `npm list`
- **AI Agents errors**: Check console for specific agent errors

## License

MIT License