/**
 * Quick test script to add friends between two users
 * Usage: node test-friends.js <user1_id> <user2_id>
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/user');

const MONGO_URL = process.env.MongoDB_URI;

async function addFriends(userId1, userId2) {
  try {
    await mongoose.connect(MONGO_URL);
    console.log('✅ Connected to MongoDB');

    const user1 = await User.findById(userId1);
    const user2 = await User.findById(userId2);

    if (!user1) {
      console.error('❌ User 1 not found:', userId1);
      process.exit(1);
    }
    if (!user2) {
      console.error('❌ User 2 not found:', userId2);
      process.exit(1);
    }

    console.log(`\n👤 User 1: ${user1.username} (${user1.email})`);
    console.log(`👤 User 2: ${user2.username} (${user2.email})\n`);

    // Add each to other's friends list if not already friends
    if (!user1.friends) user1.friends = [];
    if (!user2.friends) user2.friends = [];

    const already1 = user1.friends.some(f => f.toString() === user2._id.toString());
    const already2 = user2.friends.some(f => f.toString() === user1._id.toString());

    if (already1 && already2) {
      console.log('ℹ️  Already friends!');
    } else {
      if (!already1) user1.friends.push(user2._id);
      if (!already2) user2.friends.push(user1._id);
      
      await user1.save();
      await user2.save();
      
      console.log('✅ Friend relationship created!');
    }

    console.log(`\n${user1.username} friends count: ${user1.friends.length}`);
    console.log(`${user2.username} friends count: ${user2.friends.length}`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

const [,, id1, id2] = process.argv;

if (!id1 || !id2) {
  console.log('Usage: node test-friends.js <user1_id> <user2_id>');
  console.log('\nTo find user IDs, you can:');
  console.log('1. Check your browser localStorage after login');
  console.log('2. Query MongoDB: db.users.find({}, {username:1, email:1})');
  process.exit(1);
}

addFriends(id1, id2);
