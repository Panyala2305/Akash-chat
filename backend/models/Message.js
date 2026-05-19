// ============================================================
// models/Message.js  —  MongoDB / Mongoose version
// ============================================================
//
// Matches your MySQL messages table:
//   id, conversation_id, sender_id,
//   message_type ENUM('text','image','document'),
//   message_text, image_url, is_read, created_at, updated_at
//
// Plus the fields from your messageController that were added via ALTER TABLE:
//   file_name, file_size
//
// KEY IMPROVEMENT:
//   MySQL needed a JOIN to get sender name/pic:
//     JOIN users u ON u.id = m.sender_id
//
//   MongoDB uses .populate() — one word replaces the entire JOIN!
//     .populate('sender_id', 'name profile_pic')
// ============================================================

const mongoose = require('mongoose');

// ─── Schema ──────────────────────────────────────────────────
const messageSchema = new mongoose.Schema(
  {
    // INT FK → conversations(id)
    // In MongoDB: ObjectId that references a Conversation document
    conversation_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',   // Tells Mongoose which collection to look in for populate()
      required: true
    },

    // INT FK → users(id)
    sender_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',           // References the User collection
      required: true
    },

    // ENUM('text', 'image', 'document') DEFAULT 'text'
    // (Includes the 'document' value added via your ALTER TABLE)
    message_type: {
      type: String,
      enum: ['text', 'image', 'document'],
      default: 'text'
    },

    // TEXT DEFAULT NULL
    message_text: { type: String, default: null },

    // VARCHAR(255) DEFAULT NULL  — stores image/document URL
    image_url: { type: String, default: null },

    // These two were used in your messageController.js but missing from SQL
    // (likely added with ALTER TABLE — including them here to match actual behaviour)
    file_name: { type: String, default: null },
    file_size: { type: Number, default: null },

    // TINYINT(1) DEFAULT 0  →  Boolean in MongoDB
    is_read: { type: Boolean, default: false }
  },
  {
    // Use the exact same column names as MySQL (created_at, updated_at)
    // so your frontend code that reads message.created_at keeps working
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON:   { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Virtual 'id' — same reason as User model
// Makes message.id work even though MongoDB uses message._id
messageSchema.virtual('id').get(function () {
  return this._id.toHexString();
});

// Create the actual MongoDB model (= the 'messages' collection)
const MsgDoc = mongoose.model('Message', messageSchema);

// ─── Helper object ────────────────────────────────────────────
// This object keeps the SAME method names as your old MySQL model.
// Your controllers (messageController.js) and sockets (socketHandler.js)
// call Message.create(), Message.findById(), etc. — they keep working as-is!

const Message = {

  // -------------------------------------------------------
  // Called by: messageController.sendMessage()
  //            messageController.sendFileMessage()
  //            socketHandler → socket.on('message:send')
  //
  // REPLACES:
  //   INSERT INTO messages (conversation_id, sender_id, ...) VALUES (?, ?, ...)
  //   UPDATE conversations SET updated_at = NOW() WHERE id = ?
  // -------------------------------------------------------
  async create({ conversationId, senderId, messageType, messageText, imageUrl, fileName, fileSize }) {
    // We use mongoose.model('Conversation') instead of require('./Conversation')
    // to avoid circular dependency issues (Conversation requires Message, Message requires Conversation)
    const ConvDoc = mongoose.model('Conversation');

    const msg = await MsgDoc.create({
      conversation_id: conversationId,
      sender_id:       senderId,
      message_type:    messageType,
      message_text:    messageText || null,
      image_url:       imageUrl   || null,
      file_name:       fileName   || null,
      file_size:       fileSize   || null
    });

    // Keep the conversation's updatedAt fresh so the sidebar sorts correctly
    await ConvDoc.findByIdAndUpdate(conversationId, { updatedAt: new Date() });

    return msg._id;  // Return the new message's ObjectId
  },

  // -------------------------------------------------------
  // Called by: messageController.getMessages()
  //
  // REPLACES:
  //   SELECT m.*, u.name AS sender_name, u.profile_pic AS sender_pic
  //   FROM messages m
  //   JOIN users u ON u.id = m.sender_id
  //   WHERE m.conversation_id = ?
  //   ORDER BY m.created_at ASC
  // -------------------------------------------------------
  async getByConversation(conversationId) {
    const messages = await MsgDoc
      .find({ conversation_id: conversationId })
      .populate('sender_id', 'name profile_pic')  // ← replaces the entire JOIN
      .sort({ created_at: 1 });                   // ASC = oldest message first

    // Reshape each document to match the column names your frontend already uses:
    //   message.sender_name  (was u.name AS sender_name in SQL)
    //   message.sender_pic   (was u.profile_pic AS sender_pic in SQL)
    return messages.map(m => ({
      ...m.toObject(),
      id:          m._id,
      sender_name: m.sender_id?.name,
      sender_pic:  m.sender_id?.profile_pic,
      sender_id:   m.sender_id?._id   // Return just the ID, not the whole user object
    }));
  },

  // -------------------------------------------------------
  // Called by: messageController.getMessages()
  //            socketHandler → socket.on('messages:read')
  //
  // REPLACES:
  //   UPDATE messages SET is_read = 1
  //   WHERE conversation_id = ? AND sender_id != ? AND is_read = 0
  // -------------------------------------------------------
  async markAsRead(conversationId, userId) {
    await MsgDoc.updateMany(
      {
        conversation_id: conversationId,
        sender_id:       { $ne: userId },  // $ne = "not equal" → don't mark own messages
        is_read:         false
      },
      { is_read: true }
    );
  },

  // -------------------------------------------------------
  // Called by: messageController.sendMessage()
  //            messageController.sendFileMessage()
  //            socketHandler → socket.on('message:send')
  //
  // REPLACES:
  //   SELECT m.*, u.name AS sender_name, u.profile_pic AS sender_pic
  //   FROM messages m JOIN users u ON u.id = m.sender_id
  //   WHERE m.id = ?
  // -------------------------------------------------------
  async findById(id) {
    const m = await MsgDoc.findById(id).populate('sender_id', 'name profile_pic');
    if (!m) return null;

    return {
      ...m.toObject(),
      id:          m._id,
      sender_name: m.sender_id?.name,
      sender_pic:  m.sender_id?.profile_pic,
      sender_id:   m.sender_id?._id
    };
  }
};

module.exports = Message;