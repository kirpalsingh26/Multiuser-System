const express = require('express');
const router = express.Router();
const User = require('../models/user');
const auth = require('../middleware/auth');

// Send friend request
router.post('/send-request/:userId', auth, async (req, res) => {
    try {
        const sender = req.user.id;
        const recipient = req.params.userId;

        // Check if users exist
        const [senderUser, recipientUser] = await Promise.all([
            User.findById(sender),
            User.findById(recipient)
        ]);

        if (!senderUser || !recipientUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Check if request already exists
        const existingRequest = recipientUser.friendRequests.find(
            req => req.sender.toString() === sender
        );
        
        if (existingRequest) {
            return res.status(400).json({ error: 'Friend request already sent' });
        }

        // Check if they're already friends
        if (recipientUser.friends.includes(sender)) {
            return res.status(400).json({ error: 'Already friends' });
        }

        // Add friend request
        recipientUser.friendRequests.push({ sender });
        await recipientUser.save();

        // Emit real-time notification
        req.app.io.to(recipient).emit('newFriendRequest', {
            sender: {
                _id: senderUser._id,
                username: senderUser.username,
                profilePicture: senderUser.profilePicture,
                status: senderUser.status
            }
        });

        res.json({ message: 'Friend request sent successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Accept/Reject friend request
router.post('/respond-request/:userId', auth, async (req, res) => {
    try {
        const recipient = req.user.id;
        const sender = req.params.userId;
        const { action } = req.body; // 'accept' or 'reject'

        if (!['accept', 'reject'].includes(action)) {
            return res.status(400).json({ error: 'Invalid action' });
        }

        const [recipientUser, senderUser] = await Promise.all([
            User.findById(recipient),
            User.findById(sender)
        ]);

        if (!recipientUser || !senderUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Find and update request
        const requestIndex = recipientUser.friendRequests.findIndex(
            req => req.sender.toString() === sender
        );

        if (requestIndex === -1) {
            return res.status(404).json({ error: 'Friend request not found' });
        }

        if (action === 'accept') {
            // Add to friends list for both users
            recipientUser.friends.push(sender);
            senderUser.friends.push(recipient);

            // Send real-time notification through socket.io

            req.app.io.to(sender).emit('friendRequestAccepted', {
                user: {
                    _id: recipientUser._id,
                    username: recipientUser.username,
                    profilePicture: recipientUser.profilePicture,
                    status: recipientUser.status
                }
            });
        }

        // Remove request
        recipientUser.friendRequests.splice(requestIndex, 1);

        // Save changes
        await Promise.all([
            recipientUser.save(),
            action === 'accept' ? senderUser.save() : Promise.resolve()
        ]);

        res.json({ 
            message: `Friend request ${action}ed successfully`,
            updatedUser: recipientUser
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Get friend requests
router.get('/requests', auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id)
            .populate('friendRequests.sender', 'username profilePicture status');
        
        res.json(user.friendRequests);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Get friends list with status
router.get('/friends', auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id)
            .populate('friends', 'username profilePicture status lastSeen');
        
        res.json(user.friends);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Search for users by username or ID
router.get('/search', auth, async (req, res) => {
    try {
        const { query } = req.query;
        if (!query) {
            return res.status(400).json({ error: 'Search query is required' });
        }

        // Search by userId or username
        const users = await User.find({
            $and: [
                { _id: { $ne: req.user.id } }, // Exclude current user
                {
                    $or: [
                        { _id: query.match(/^[0-9a-fA-F]{24}$/) ? query : null }, // If query is valid ObjectId
                        { username: new RegExp(query, 'i') }
                    ]
                }
            ]
        })
        .select('username profilePicture status')
        .limit(10);

        // For each user, check if they're already friends or have pending requests
        const currentUser = await User.findById(req.user.id)
            .select('friends friendRequests');

        const usersWithStatus = users.map(user => {
            const isFriend = currentUser.friends.includes(user._id);
            const pendingRequest = currentUser.friendRequests.find(
                req => req.sender.toString() === user._id.toString()
            );
            const sentRequest = user.friendRequests?.find(
                req => req.sender.toString() === req.user.id
            );

            return {
                ...user.toJSON(),
                isFriend,
                hasPendingRequest: !!pendingRequest,
                hasReceivedRequest: !!sentRequest
            };
        });

        res.json(usersWithStatus);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;