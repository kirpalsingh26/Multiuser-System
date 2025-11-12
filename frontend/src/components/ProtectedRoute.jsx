import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FaLock } from 'react-icons/fa';
import { useStoredUser } from '../hooks/useStoredUser';

const ProtectedRoute = ({ children }) => {
  const [user] = useStoredUser();
  const navigate = useNavigate();

  // Check if user is actually logged in (not the default mock user)
  const isLoggedIn = user && localStorage.getItem('user');

  if (!isLoggedIn) {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="relative max-w-md w-full"
        >
          {/* Glassmorphism Card */}
          <div className="bg-gray-900/60 backdrop-blur-xl rounded-2xl border border-gray-700/30 shadow-2xl p-12 text-center relative overflow-hidden">
            {/* Top gradient bar */}
            <div className="absolute top-0 left-0 w-full h-1 bg-linear-to-r from-rose-500/50 via-purple-500/50 to-blue-500/50" />
            
            {/* Animated background circles */}
            <div className="absolute top-10 left-10 w-32 h-32 bg-rose-500/10 rounded-full blur-3xl animate-pulse" />
            <div className="absolute bottom-10 right-10 w-40 h-40 bg-purple-500/10 rounded-full blur-3xl animate-pulse delay-700" />
            
            {/* Lock Icon */}
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
              className="relative z-10"
            >
              <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-rose-500/20 border-2 border-rose-500/50 mb-6">
                <FaLock className="text-5xl text-rose-500" />
              </div>
            </motion.div>

            {/* Title */}
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="text-3xl font-bold text-white mb-4 relative z-10"
            >
              Access Restricted
            </motion.h2>

            {/* Description */}
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="text-gray-300 mb-8 leading-relaxed relative z-10"
            >
              You need to be logged in to access this feature. Please login to continue exploring our amazing features.
            </motion.p>

            {/* Login Button */}
            <motion.button
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/login')}
              className="relative z-10 w-full px-8 py-4 bg-linear-to-r from-rose-500 to-purple-600 text-white font-bold rounded-xl shadow-lg hover:shadow-rose-500/50 transition-all duration-300"
            >
              Login to Continue
            </motion.button>

            {/* Register Link */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="mt-6 text-gray-400 text-sm relative z-10"
            >
              Don't have an account?{' '}
              <button
                onClick={() => navigate('/register')}
                className="text-rose-500 hover:text-rose-400 font-semibold transition-colors"
              >
                Register here
              </button>
            </motion.p>
          </div>

          {/* Additional glow effect */}
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-rose-500/20 via-purple-500/20 to-blue-500/20 blur-3xl rounded-2xl" />
        </motion.div>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
