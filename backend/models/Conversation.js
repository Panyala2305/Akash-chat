// ============================================================
// models/Conversation.js  —  MongoDB / Mongoose version
// ============================================================
//
// This is the BIGGEST SIMPLIFICATION in the whole migration!
//
// MySQL needed 2 separate tables:
//   conversations          (id, created_at, updated_at)
//   conversation_participants (conversation_id, user_id) ← join table
//
//   To find who's in a conversation, you needed a JOIN:
//     SELECT user_id FROM conversation_participants WHERE conversation_id = 5
//
// MongoDB uses 1 document with a participants ARRAY:
//   { _id: "abc123", participants: ["userId1", "userId2"], updatedAt: "..." }
//
//   No JOIN needed — the participants are right there inside the document!
//
// METHOD NAMES are kept identical to the old MySQL model so
// conversationController.js needs ZERO changes.
// ============================================================

const mongoose = require('mongoose');

// ─── Schema ──────────────────────────────────────────────────
const conversationSchema = new mongoose.Schema(
  {
    // ✅ This single field replaces the ENTIRE conversation_participants table!
    // It's an array of ObjectIds, each pointing to a User document.
    // (Like an array of Foreign Keys to the users table)
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'   // Enables .populate('participants') if ever needed
      }
    ]
  },
  {
    // Adds createdAt + updatedAt automatically
    // Replaces: created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    //           updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    timestamps: true,
    toJSON:   { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Virtual 'id' — same reason as User and Message models
conversationSchema.virtual('id').get(function () {
  return this._id.toHexString();
});

// Create the MongoDB 'conversations' collection
const ConvDoc = mongoose.model('Conversation', conversationSchema);

// ─── Helper object ────────────────────────────────────────────
// Same method names as your old MySQL Conversation model.
// conversationController.js calls these — it needs NO changes!

const Conversation = {

  // -------------------------------------------------------
  // Called by: conversationController.createOrGetConversation()
  //
  // REPLACES this complex JOIN query:
  //   SELECT c.* FROM conversations c
  //   JOIN conversation_participants cp1
  //     ON c.id = cp1.conversation_id AND cp1.user_id = ?
  //   JOIN conversation_participants cp2
  //     ON c.id = cp2.conversation_id AND cp2.user_id = ?
  // -------------------------------------------------------
  async findBetweenUsers(userId1, userId2) {
    return await ConvDoc.findOne({
      // $all means: the participants array must contain ALL of these values
      // i.e., the conversation must have BOTH users as participants
      participants: { $all: [userId1, userId2] }
    });
  },

  // -------------------------------------------------------
  // Called by: conversationController.createOrGetConversation()
  //
  // REPLACES (with a full transaction in MySQL!):
  //   BEGIN TRANSACTION
  //   INSERT INTO conversations () VALUES ()
  //   INSERT INTO conversation_participants (conversation_id, user_id)
  //     VALUES (?, ?), (?, ?)
  //   COMMIT
  //
  // MongoDB: One single .create() call — no transaction needed!
  // -------------------------------------------------------
  async createBetweenUsers(userId1, userId2) {
    const conv = await ConvDoc.create({
      participants: [userId1, userId2]  // Both users in a single document
    });
    return conv._id;
  },

  // -------------------------------------------------------
  // Called by: conversationController.getConversations()
  // This powers the sidebar — shows all conversations with
  // the other user's name, pic, online status, last message, unread count
  //
  // REPLACES the huge SQL query with multiple JOINs, subqueries, and COALESCE
  // -------------------------------------------------------
  async getAllForUser(userId) {
    // Use mongoose.model() instead of require() to avoid circular dependency
    // (Message model requires Conversation model and vice versa)
    const MsgDoc  = mongoose.model('Message');
    const UserDoc = mongoose.model('User');

    // Get all conversations where the current user is a participant
    // Sort by updatedAt DESC = most recently active conversations first
    const conversations = await ConvDoc.find({ participants: userId })
      .sort({ updatedAt: -1 });

    // For each conversation, gather the sidebar data
    // Promise.all runs all these async operations in parallel (fast!)
    const results = await Promise.all(
      conversations.map(async (conv) => {

        // ── Find the OTHER user's ID ──────────────────────
        // conv.participants = [userId1, userId2]
        // We want the one that is NOT the current user
        const otherUserId = conv.participants.find(
          (p) => p.toString() !== userId.toString()
        );

        // ── Get the other user's profile ─────────────────
        // REPLACES: JOIN users u ON u.id = cp2.user_id
        const otherUser = await UserDoc.findById(otherUserId)
          .select('name profile_pic is_online last_seen');

        // ── Get the last message (for sidebar preview) ────
        // REPLACES:
        //   LEFT JOIN messages m ON m.id = (
        //     SELECT id FROM messages WHERE conversation_id = c.id
        //     ORDER BY created_at DESC LIMIT 1
        //   )
        const lastMsg = await MsgDoc.findOne({ conversation_id: conv._id })
          .sort({ created_at: -1 });

        // ── Count unread messages ─────────────────────────
        // REPLACES:
        //   (SELECT COUNT(*) FROM messages
        //    WHERE conversation_id = c.id AND is_read = 0 AND sender_id != ?)
        const unreadCount = await MsgDoc.countDocuments({
          conversation_id: conv._id,
          sender_id:       { $ne: userId },  // Not sent by current user
          is_read:         false
        });

        // Return the exact shape your frontend already expects
        // (same field names as your old MySQL query's column aliases)
        return {
          id:                conv._id,
          updated_at:        conv.updatedAt,
          other_user_id:     otherUser?._id,
          other_user_name:   otherUser?.name,
          other_user_pic:    otherUser?.profile_pic,
          is_online:         otherUser?.is_online,
          last_seen:         otherUser?.last_seen,
          last_message:      lastMsg?.message_text,
          last_message_type: lastMsg?.message_type,
          last_message_time: lastMsg?.created_at,
          unread_count:      unreadCount
        };
      })
    );

    return results;
  },

  // Used by Message.js to update the conversation's updatedAt timestamp
  // when a new message is sent (keeps sidebar sorting accurate)
  findByIdAndUpdate: (...args) => ConvDoc.findByIdAndUpdate(...args)
};

module.exports = Conversation;