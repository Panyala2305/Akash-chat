// This is the file you run to start everything.
// It connects to MongoDB first, then creates the HTTP server
// and attaches Socket.IO to it.
//
// KEY CHANGE: We now call connectDB() BEFORE starting the server.
// This ensures MongoDB is ready before any requests come in.

const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const socketHandler = require('./sockets/socketHandler');
const connectDB = require('./config/db');  // ← NEW: import MongoDB connector
require('dotenv').config();

const PORT = process.env.PORT || 5000;

// Step 1: Connect to MongoDB Atlas
// Step 2: Only THEN start the HTTP server
connectDB().then(() => {

  // Create HTTP server from Express app
  const server = http.createServer(app);

  // Attach Socket.IO to the HTTP server
  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL,
      credentials: true,
      methods: ['GET', 'POST']
    }
  });

  // Initialize all socket event handlers
  socketHandler(io);

  // Start listening for requests
  server.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });

});