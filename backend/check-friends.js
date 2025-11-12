/**
 * Check if user exists and has friends in the database
 */
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/user');

const MONGO_URL = process.env.MongoDB_URI;

async function checkUser(userId) {
  try {
    await mongoose.connect(MONGO_URL);
    console.log('✅ Connected to MongoDB\n');

    const user = await User.findById(userId).populate('friends', '-password');
    
    if (!user) {
      console.error('❌ User not found with ID:', userId);
      console.log('\n💡 Finding all users in database...\n');
      
      const allUsers = await User.find({}).select('username email _id').limit(10);
      console.log('Available users:');
      allUsers.forEach(u => {
        console.log(`  - ${u.username} (${u.email}) - ID: ${u._id}`);
      });
      
      process.exit(1);
    }

    console.log('👤 User Found:');
    console.log(`   Username: ${user.username}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   ID: ${user._id}`);
    console.log(`   Friends count: ${user.friends ? user.friends.length : 0}`);
    
    if (user.friends && user.friends.length > 0) {
      console.log('\n👥 Friends:');
      user.friends.forEach((f, i) => {
        console.log(`   ${i + 1}. ${f.username} (${f.email}) - ID: ${f._id}`);
      });
    } else {
      console.log('\n⚠️  No friends found for this user.');
      console.log('\n💡 To add friends, you can:');
      console.log('   1. Use the app UI to send friend requests');
      console.log('   2. Run: node test-friends.js USER_ID_1 USER_ID_2');
      
      // Show other users they could befriend
      const others = await User.find({ _id: { $ne: user._id } }).select('username email _id').limit(5);
      if (others.length > 0) {
        console.log('\n📋 Other users you could add as friends:');
        others.forEach(u => {
          console.log(`   - ${u.username} (${u.email}) - ID: ${u._id}`);
          console.log(`     Command: node test-friends.js ${userId} ${u._id}`);
        });
      }
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

const [,, userId] = process.argv;

if (!userId) {
  console.log('Usage: node check-friends.js <user_id>');
  console.log('\nExample: node check-friends.js 6905d013fdd151dfc93aef18');
  process.exit(1);
}

checkUser(userId);
