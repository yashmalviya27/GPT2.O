const chatModel = require("../models/chat.model");



async function chatHandler(req, res) {
    const { title } = req.body;
    const user = req.user;

    const chat = await chatModel.create({ user: user._id, title });
    res.status(201).json({
        success: true,
        message: "Chat created successfully",
        chat
    });
}


module.exports = {
    chatHandler
};