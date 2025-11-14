import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import 'remixicon/fonts/remixicon.css';
import { AUTH_BASE } from '../config/api';

const Login = () => {
    const [formData, setFormData] = useState({
        email: '',
        password: ''
    });
    const navigate = useNavigate();

    const handleSubmit = (e) => {
        e.preventDefault();
                // Send login request
                axios.post(`${AUTH_BASE}/login`, formData)
                    .then(res => {
                        console.log('Login successful:', res.data);
                        // store user in localStorage
                        if (res.data && res.data.user) {
                            localStorage.setItem('user', JSON.stringify(res.data.user));
                            navigate('/profile');
                        }
                    })
                    .catch(err => {
                        console.error('Login error:', err.response?.data || err.message);
                    });
    };

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    return (
        <div className="min-h-screen pt-20 px-4 flex items-center justify-center bg-linear-to-br from-gray-900 via-black to-gray-800">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,var(--tw-gradient-stops))] from-rose-500/20 via-transparent to-transparent"></div>
            
            <motion.div 
                className="max-w-md w-full space-y-8 p-8 bg-gray-900/60 backdrop-blur-xl rounded-2xl border border-gray-700/30 shadow-2xl relative z-10"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
            >
                <div className="flex flex-col items-center">
                    <motion.div
                        className="w-16 h-16 bg-linear-to-br from-rose-500 to-pink-500 rounded-full flex items-center justify-center mb-6"
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                    >
                        <i className="ri-user-line text-2xl text-white"></i>
                    </motion.div>
                    <h2 className="text-center text-3xl font-bold bg-clip-text text-transparent bg-linear-to-r from-rose-400 to-pink-500">
                        Welcome Back
                    </h2>
                    <p className="mt-2 text-gray-400">Sign in to your account</p>
                </div>

                <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
                    <div className="space-y-5">
                        <div className="relative">
                            <motion.div
                                className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 0.2 }}
                            >
                                <i className="ri-mail-line"></i>
                            </motion.div>
                            <motion.input
                                whileFocus={{ scale: 1.01 }}
                                id="email"
                                name="email"
                                type="email"
                                required
                                className="block w-full pl-10 px-4 py-3 bg-gray-800/50 border border-gray-700/50 text-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500/50 backdrop-blur-sm transition-all duration-200 placeholder:text-gray-500"
                                placeholder="Email address"
                                value={formData.email}
                                onChange={handleChange}
                            />
                        </div>
                        <div className="relative">
                            <motion.div
                                className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 0.3 }}
                            >
                                <i className="ri-lock-line"></i>
                            </motion.div>
                            <motion.input
                                whileFocus={{ scale: 1.01 }}
                                id="password"
                                name="password"
                                type="password"
                                required
                                className="block w-full pl-10 px-4 py-3 bg-gray-800/50 border border-gray-700/50 text-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500/50 backdrop-blur-sm transition-all duration-200 placeholder:text-gray-500"
                                placeholder="Password"
                                value={formData.password}
                                onChange={handleChange}
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between">
                        <div className="flex items-center">
                            <input
                                id="remember-me"
                                name="remember-me"
                                type="checkbox"
                                className="h-4 w-4 bg-gray-800 border-gray-700 rounded text-rose-500 focus:ring-rose-500/50"
                            />
                            <label htmlFor="remember-me" className="ml-2 block text-sm text-gray-400">
                                Remember me
                            </label>
                        </div>

                        <div className="text-sm">
                            <a href="#" className="font-medium text-rose-400 hover:text-rose-300 transition-colors duration-200">
                                Forgot password?
                            </a>
                        </div>
                    </div>

                    <div>
                        <motion.button
                            whileHover={{ scale: 1.01, background: 'linear-gradient(to right, #f43f5e, #ec4899)' }}
                            whileTap={{ scale: 0.98 }}
                            type="submit"
                            className="group relative w-full flex justify-center py-3 px-4 border-0 font-medium rounded-xl text-white bg-linear-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-rose-500 shadow-lg shadow-rose-500/30 transition-all duration-200"
                        >
                            Sign in
                        </motion.button>
                    </div>

                    <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-gray-700"></div>
                        </div>
                        <div className="relative flex justify-center text-sm">
                            <span className="px-2 text-gray-400 bg-gray-900/60">Or continue with</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={() => console.log('Google Sign In')}
                            className="flex items-center justify-center px-4 py-3 space-x-2 bg-gray-800/40 hover:bg-gray-800/60 text-white rounded-xl border border-gray-700/50 backdrop-blur-sm transition-all duration-200 group"
                        >
                            <i className="ri-google-fill text-xl group-hover:text-rose-400 transition-colors duration-200"></i>
                            <span className="text-sm font-medium">Google</span>
                        </motion.button>

                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={() => console.log('Apple Sign In')}
                            className="flex items-center justify-center px-4 py-3 space-x-2 bg-gray-800/40 hover:bg-gray-800/60 text-white rounded-xl border border-gray-700/50 backdrop-blur-sm transition-all duration-200 group"
                        >
                            <i className="ri-apple-fill text-xl group-hover:text-rose-400 transition-colors duration-200"></i>
                            <span className="text-sm font-medium">Apple</span>
                        </motion.button>
                    </div>

                    <div className="text-center">
                        <p className="text-sm text-gray-400">
                            Don't have an account?{' '}
                            <Link to="/register" className="font-medium text-rose-400 hover:text-rose-300 transition-colors duration-200">
                                Register here
                            </Link>
                        </p>
                    </div>
                </form>
            </motion.div>
        </div>
    );
};

export default Login;