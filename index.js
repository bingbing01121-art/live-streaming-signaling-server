const express = require('express');
const http = require('http');
const WebSocket = require('ws');

const app = express();
const port = process.env.PORT || 3000;

// Create HTTP server
const server = http.createServer(app);

// Initialize WebSocket server instance
const wss = new WebSocket.Server({ server });

// Store connected clients and their room/user info
const clients = new Map(); // Map<ws, { userId: string, roomId: string }>

// Helper to broadcast messages to clients in a specific room
function broadcastToRoom(roomId, senderWs, message) {
    wss.clients.forEach(client => {
        const clientInfo = clients.get(client);
        if (client !== senderWs && client.readyState === WebSocket.OPEN && clientInfo && clientInfo.roomId === roomId) {
            client.send(JSON.stringify(message));
        }
    });
}

// WebSocket connection handling
wss.on('connection', ws => {
    // Assign a temporary ID or wait for 'join_room' to set userId/roomId
    const clientId = Math.random().toString(36).substring(7);
    clients.set(ws, { clientId }); // Store initial client info

    console.log(`Client connected: ${clientId}`);

    ws.on('message', message => {
        const clientInfo = clients.get(ws);
        let parsedMessage;
        try {
            parsedMessage = JSON.parse(message.toString());
        } catch (e) {
            console.error(`Invalid JSON message from client ${clientInfo.clientId}:`, message.toString());
            ws.send(JSON.stringify({ event: 'error', payload: 'Invalid JSON format' }));
            return;
        }

        console.log(`Received event '${parsedMessage.event}' from client ${clientInfo.clientId} in room ${clientInfo.roomId || 'N/A'}`);

        switch (parsedMessage.event) {
            case 'join_room':
                if (parsedMessage.payload && parsedMessage.payload.roomId && parsedMessage.payload.userId) {
                    const { roomId, userId } = parsedMessage.payload;
                    // Update client's info with actual userId and roomId
                    clients.set(ws, { ...clientInfo, roomId, userId });

                    console.log(`Client ${userId} joined room ${roomId}`);

                    // Notify others in the room about new joiner
                    broadcastToRoom(roomId, ws, {
                        event: 'live.audience.join',
                        payload: { userId: userId, timestamp: Date.now() }
                    });

                    // Send a confirmation back to the joining client
                    ws.send(JSON.stringify({
                        event: 'join_room_success',
                        payload: { roomId, userId }
                    }));
                } else {
                    ws.send(JSON.stringify({ event: 'error', payload: 'join_room event requires roomId and userId' }));
                }
                break;

            case 'live.chat.message':
            case 'live.like':
            case 'live.gift.send':
                if (clientInfo.roomId && clientInfo.userId) {
                    const messageToBroadcast = {
                        event: parsedMessage.event,
                        payload: {
                            ...parsedMessage.payload,
                            senderId: clientInfo.userId,
                            roomId: clientInfo.roomId,
                            timestamp: Date.now()
                        }
                    };
                    broadcastToRoom(clientInfo.roomId, ws, messageToBroadcast);
                    console.log(`Broadcasted '${parsedMessage.event}' in room ${clientInfo.roomId} from ${clientInfo.userId}`);
                } else {
                    ws.send(JSON.stringify({ event: 'error', payload: 'Must join a room to send this event' }));
                }
                break;

            // Add moderation handling (example: simple mute)
            case 'live.chat.moderation':
                if (clientInfo.roomId && clientInfo.userId && parsedMessage.payload && parsedMessage.payload.targetUserId && parsedMessage.payload.action) {
                    // For a real app, you'd check if sender has moderation rights
                    // For now, just broadcast the moderation action
                    const messageToBroadcast = {
                        event: 'live.chat.moderation',
                        payload: {
                            ...parsedMessage.payload,
                            moderatorId: clientInfo.userId,
                            roomId: clientInfo.roomId,
                            timestamp: Date.now()
                        }
                    };
                    broadcastToRoom(clientInfo.roomId, ws, messageToBroadcast);
                    console.log(`Broadcasted moderation action in room ${clientInfo.roomId} by ${clientInfo.userId}`);
                } else {
                    ws.send(JSON.stringify({ event: 'error', payload: 'Invalid moderation event payload' }));
                }
                break;

            default:
                ws.send(JSON.stringify({ event: 'error', payload: `Unknown event: ${parsedMessage.event}` }));
                break;
        }
    });

    ws.on('close', () => {
        const clientInfo = clients.get(ws);
        clients.delete(ws);
        console.log(`Client disconnected: ${clientInfo.clientId}`);

        // If client was in a room, notify others of their departure
        if (clientInfo.roomId && clientInfo.userId) {
            broadcastToRoom(clientInfo.roomId, null, { // senderWs is null for server-initiated broadcast
                event: 'live.audience.leave',
                payload: { userId: clientInfo.userId, timestamp: Date.now() }
            });
            console.log(`Client ${clientInfo.userId} left room ${clientInfo.roomId}`);
        }
    });

    ws.on('error', error => {
        console.error(`WebSocket error for client ${clients.get(ws)?.clientId}:`, error);
    });
});

// Basic HTTP route for testing server status
app.get('/', (req, res) => {
    res.send('Live Streaming Signaling Server is running!');
});

// Start the HTTP server
server.listen(port, () => {
    console.log(`Server started on port ${port}`);
});
