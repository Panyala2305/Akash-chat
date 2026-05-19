// ============================================================
// models/User.js  —  MongoDB / Mongoose version
// ============================================================
//
// OLD approach (MySQL):
//   const pool = require('../config/db')
//   pool.query('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', [...])
//
// NEW approach (MongoDB + Mongoose):
//   Define a Schema → Mongoose handles all DB operations.
//   No SQL. No pool. Clean JavaScript objects.
//
// This file matches your MySQL users table exactly:
//   name, email, password, profile_pic, bio, is_online, last_seen,
//   created_at (= createdAt), updated_at (= updatedAt)
// ============================================================

const mongoose = require('mongoose');

// ─── Schema ──────────────────────────────────────────────────
// A Schema defines the structure (shape) of documents in a collection.
// Think of it like the CREATE TABLE statement in MySQL.

const userSchema = new mongoose.Schema(
  {
    // VARCHAR(100) NOT NULL
    name: {
      type: String,
      required: true,
      trim: true          // Automatically strips whitespace from both ends
    },

    // VARCHAR(150) NOT NULL UNIQUE
    email: {
      type: String,
      required: true,
      unique: true,       // Creates a unique index — same as UNIQUE in MySQL
      lowercase: true,    // Always stores email in lowercase
      trim: true
    },

    // VARCHAR(255) NOT NULL
    password: {
      type: String,
      required: true
    },

    // VARCHAR(255) DEFAULT NULL
    profile_pic: {
      type: String,
      default: ''
    },

    // TEXT DEFAULT NULL
    bio: {
      type: String,
      default: ''
    },

    // TINYINT(1) DEFAULT 0  →  Boolean in MongoDB
    is_online: {
      type: Boolean,
      default: false
    },

    // DATETIME DEFAULT NULL
    last_seen: {
      type: Date,
      default: null
    }
  },
  {
    // timestamps: true  →  automatically adds createdAt + updatedAt
    // This replaces: created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    //                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    timestamps: true,

    // These two lines make sure the virtual 'id' field is included
    // when Mongoose converts a document to JSON or plain object
    toJSON:   { virtuals: true },
    toObject: { virtuals: true }
  }
);

// ─── Virtual 'id' field ───────────────────────────────────────
// PROBLEM:  MySQL gives every row a numeric id (1, 2, 3...)
//           MongoDB gives every document an ObjectId (_id: "507f1f77bcf86cd799439011")
//
// IMPACT:   Your controllers all use:
//             user.id         (in authController)
//             req.user.id     (in conversationController)
//             socket.user.id  (in socketHandler)
//
// SOLUTION: This virtual makes user.id return the same value as user._id
//           so you don't need to change your controllers, routes, or sockets at all!
userSchema.virtual('id').get(function () {
  return this._id.toHexString();  // Convert ObjectId to string
});

// ─── Static Methods ───────────────────────────────────────────
// These are the same method names your old MySQL model had.
// By keeping the same names, your controllers don't need ANY changes!

// authController calls: User.findByEmail(email)
// REPLACES: pool.query('SELECT * FROM users WHERE email = ?', [email])
userSchema.statics.findByEmail = async function (email) {
  return await this.findOne({ email });
};

// authController calls: User.findById(userId) after creating a user
// userController calls: User.findById(req.params.id)
// NOTE: Mongoose has a built-in findById() that works automatically.
//       We add findById_safe() as a helper that excludes the password.
// REPLACES: pool.query('SELECT id, name, email, profile_pic, bio, is_online, last_seen FROM users WHERE id = ?')
userSchema.statics.findById_safe = async function (id) {
  return await this.findById(id).select('-password');
  // .select('-password') means "give me ALL fields EXCEPT password"
};

// userController calls: User.search(q, req.user.id)
// REPLACES: pool.query('SELECT ... FROM users WHERE (name LIKE ? OR email LIKE ?) AND id != ?')
userSchema.statics.search = async function (query, currentUserId) {
  return await this.find({
    _id: { $ne: currentUserId },         // $ne = "not equal" → excludes the current user
    $or: [
      { name:  { $regex: query, $options: 'i' } },  // LIKE '%query%', case-insensitive
      { email: { $regex: query, $options: 'i' } }
    ]
  })
  .select('name email profile_pic is_online last_seen')
  .limit(20);
};

// socketHandler calls: User.setOnlineStatus(userId, true/false)
// REPLACES: pool.query('UPDATE users SET is_online = ?, last_seen = NOW() WHERE id = ?')
userSchema.statics.setOnlineStatus = async function (id, isOnline) {
  await this.findByIdAndUpdate(id, {
    is_online: isOnline,
    last_seen: new Date()
  });
};

// userController calls: User.updateProfilePic(id, picUrl)
// REPLACES: pool.query('UPDATE users SET profile_pic = ? WHERE id = ?')
userSchema.statics.updateProfilePic = async function (id, picUrl) {
  await this.findByIdAndUpdate(id, { profile_pic: picUrl });
};

// ─── Create and export the Model ─────────────────────────────
// mongoose.model('User', userSchema) creates the 'users' collection in MongoDB
// (Mongoose automatically lowercases and pluralizes the name: 'User' → 'users')
const User = mongoose.model('User', userSchema);

module.exports = User;