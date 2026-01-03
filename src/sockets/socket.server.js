const { Server, Socket } = require("socket.io");
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const userModel = require('../models/user.model');
const { getAIResponse } = require("../services/ai.service");
const messageModel = require("../models/message.model");

function initSocketServer(httpServer) {

    const io = new Server(httpServer, {})

    // this is for checking cookie in socket handshake
    // this is the middleware between client and server
    // there is a problem here that some of them are not know this middleware
    io.use(async (Socket, next) => {
        const cookies = cookie.parse(Socket.handshake?.headers.cookie || '');
        const token = cookies.token;
        if (!token) {
            console.log('No token found in cookies');
            return next(new Error('Unauthorized'));
        }
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await userModel.findById(decoded.id);
            Socket.user = user;
            next();

        } catch (error) {
            console.log('Invalid token');
            return next(new Error('Unauthorized'));
        }

    })


    // this is for listening connection

    io.on('connection', (Socket) => {
        // console.log('Connected to socket', Socket.user);
        // console.log('New client connected', Socket.id);

        Socket.on('disconnect', () => {
            console.log('Client disconnected', Socket.id);
        });

        Socket.on('ai-reply', async (messagePayload) => {
            try {
                console.log('Message from client:', messagePayload);

                // 1️⃣ Save user message
                await messageModel.create({
                    user: Socket.user._id,
                    chat: messagePayload.chat,
                    content: messagePayload.message,
                    role: 'user'
                });

                // 2️⃣ Fetch chat history
                const chatHistory = (await messageModel.find({ chat: messagePayload.chat }).sort({ createdAt: -1 }).limit(10)).reverse();

                // Convert chatHistory into Gemini format
                const formattedHistory = chatHistory.map(item => ({
                    role: item.role === 'user' ? 'user' : 'model',
                    parts: [{ text: item.content }]
                }));

                // 3️⃣ Get AI response
                // this is the simple way to get response
                // const responce = await getAIResponse(messagePayload.message);
                // and this is the complex way and get history or for short memorization

                const response = await getAIResponse(formattedHistory);

                console.log('AI response:', response);

                // 4️⃣ Save AI reply
                await messageModel.create({
                    user: Socket.user._id,
                    chat: messagePayload.chat,
                    content: response,
                    role: 'model'
                });

                // 5️⃣ Send back to client
                Socket.emit('ai-response', {
                    content: response,
                    chat: {
                        id: Socket.id,
                        user: messagePayload.chat
                    }
                });
            } catch (error) {
                console.error("Socket error:", error);
            }
        });
    });


    return io;

}

module.exports = {
    initSocketServer
}