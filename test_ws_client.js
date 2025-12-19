const WebSocket = require('ws');

const roomId = 'testRoom123';
const user1Id = 'user_alice';
const user2Id = 'user_bob';

const ws1 = new WebSocket('ws://localhost:3000');
const ws2 = new WebSocket('ws://localhost:3000');

let client1Joined = false;
let client2Joined = false;

const checkAndSendMessage = () => {
    if (client1Joined && client2Joined) {
        console.log(`Both clients joined. Client 1 (${user1Id}) sending message...`);
        ws1.send(JSON.stringify({
            event: 'live.chat.message',
            payload: {
                text: 'Hello everyone in the room!'
            }
        }));
    }
};

ws1.onopen = () => {
    console.log(`Client 1 (${user1Id}) connected. Sending join_room event.`);
    ws1.send(JSON.stringify({
        event: 'join_room',
        payload: { roomId: roomId, userId: user1Id }
    }));
};

ws2.onopen = () => {
    console.log(`Client 2 (${user2Id}) connected. Sending join_room event.`);
    ws2.send(JSON.stringify({
        event: 'join_room',
        payload: { roomId: roomId, userId: user2Id }
    }));
};

ws1.onmessage = event => {
    const message = JSON.parse(event.data);
    console.log(`Client 1 (${user1Id}) received:`, message);
    if (message.event === 'join_room_success') {
        client1Joined = true;
        checkAndSendMessage();
    }
};

ws2.onmessage = event => {
    const message = JSON.parse(event.data);
    console.log(`Client 2 (${user2Id}) received:`, message);
    if (message.event === 'join_room_success') {
        client2Joined = true;
        checkAndSendMessage();
    }
};

ws1.onclose = () => {
    console.log(`Client 1 (${user1Id}) disconnected`);
};

ws2.onclose = () => {
    console.log(`Client 2 (${user2Id}) disconnected`);
};

ws1.onerror = error => {
    console.error(`Client 1 (${user1Id}) error:`, error.message);
};

ws2.onerror = error => {
    console.error(`Client 2 (${user2Id}) error:`, error.message);
};
