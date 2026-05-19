// This file connects our app to MongoDB using Mongoose.
//
// Mongoose is an ODM (Object Document Mapper):
//   - It lets you define Schemas (the shape/structure of your data)
//   - It handles all MongoDB operations using JavaScript objects
//   - No more SQL queries!
//
// OLD: mysql.createPool({ host, user, password, database })
// NEW: mongoose.connect(uri)  ← much simpler!

const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    // Exit the process — no point running the server without a database
    process.exit(1);
  }
};

module.exports = connectDB;