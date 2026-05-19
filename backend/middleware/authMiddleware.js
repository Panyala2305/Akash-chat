// ============================================================
// middleware/authMiddleware.js  —  MongoDB / Mongoose version
// ============================================================
//
// This middleware runs BEFORE protected route handlers.
// It checks if the request has a valid JWT cookie.
// If yes → continue to route. If no → send 401 Unauthorized.
//
// KEY CHANGE:
//   OLD: const pool = require('../config/db')
//        const [rows] = await pool.query('SELECT ... FROM users WHERE id = ?', [decoded.id])
//        req.user = rows[0]
//
//   NEW: const User = require('../models/User')
//        const user = await User.findById(decoded.id).select('-password')
//        req.user = user
//
// Everything else stays the same. Routes using this middleware
// still access req.user.id, req.user.name, req.user.email, etc.
// ============================================================

const jwt  = require('jsonwebtoken');
const User = require('../models/User');  // ← was: require('../config/db')

const protect = async (req, res, next) => {
  const token = req.cookies.jwt; // Read the cookie named 'jwt'

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    // Verify the token using our secret key
    // If tampered with or expired, this throws an error
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Get the user from MongoDB using the ID stored in the token
    // .select('-password') = return all fields EXCEPT password (security!)
    //
    // REPLACES:
    //   const [rows] = await pool.query(
    //     'SELECT id, name, email, profile_pic, bio, is_online, last_seen FROM users WHERE id = ?',
    //     [decoded.id]
    //   );
    //   if (rows.length === 0) { ... }
    //   req.user = rows[0];
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({ message: 'User not found' });
    }

    req.user = user;  // Attach user to request (controllers use req.user.id, etc.)
    next();           // Move on to the actual route handler

  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, invalid token' });
  }
};

module.exports = { protect };