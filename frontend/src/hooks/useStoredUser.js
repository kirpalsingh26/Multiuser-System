import { useState } from 'react';

export const useStoredUser = () => {
  const getStoredUser = () => {
    try {
      return JSON.parse(localStorage.getItem('user'));
    } catch (e) {
      return null;
    }
  };

  const [user, setUser] = useState(() => {
    const stored = getStoredUser();
    if (!stored) {
      // Return a guest user shape with no userId when not logged in
      return {
        name: 'Guest',
        email: '',
        userId: '',
        profilePicture: null,
        gender: null,
        role: '',
        location: '',
        joinDate: '',
        friends: []
      };
    }

    return {
      name: stored.username || stored.name || 'User',
      email: stored.email || '',
      userId: stored._id || stored.userId || '',
      profilePicture: stored.profilePicture || null,
      gender: stored.gender || null,
      role: stored.role || '',
      location: stored.location || '',
      joinDate: stored.joinDate || '',
      friends: stored.friends || []
    };
  });

  return [user, setUser];
};