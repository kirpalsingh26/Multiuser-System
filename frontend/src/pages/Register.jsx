import React, { useState } from 'react';
import axios from 'axios';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import 'remixicon/fonts/remixicon.css';
import { AUTH_BASE } from '../config/api';

const Register = () => {
    const [formData, setFormData] = useState({
        username: '',
        email: '',
        password: '',
        confirmPassword: '',
        gender: 'male' // default value
    });
    const navigate = useNavigate();

    const handleSubmit = (e) => {
        e.preventDefault();
                axios.post(`${AUTH_BASE}/register`, formData)
                    .then(response => {
                        console.log('Registration successful:', response.data);
                        // After registering, redirect user to login so they can authenticate
                        navigate('/login');
                    })
                    .catch(error => {
                        const msg = error?.response?.data?.error || error.message || 'Registration failed';
                        console.error('There was an error registering!', msg);
                        if (msg === 'This name or email already exist') {
                            window.alert('This name or email already exist');
                        } else {
                            window.alert(msg);
                        }
                    });
        console.log('Registration data:', formData);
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
                        <i className="ri-user-add-line text-2xl text-white"></i>
                    </motion.div>
                    <h2 className="text-center text-3xl font-bold bg-clip-text text-transparent bg-linear-to-r from-rose-400 to-pink-500">
                        Create Account
                    </h2>
                    <p className="mt-2 text-gray-400">Join our community today</p>
                </div>

                <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
                    <div className="space-y-5">
                        <div className="relative">
                            <motion.div
                                className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 0.1 }}
                            >
                                <i className="ri-user-line"></i>
                            </motion.div>
                            <motion.input
                                whileFocus={{ scale: 1.01 }}
                                id="username"
                                name="username"
                                type="text"
                                required
                                className="block w-full pl-10 px-4 py-3 bg-gray-800/50 border border-gray-700/50 text-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500/50 backdrop-blur-sm transition-all duration-200 placeholder:text-gray-500"
                                placeholder="Full Name"
                                value={formData.username}
                                onChange={handleChange}
                            />
                        </div>
                        
                        {/* Gender Selection */}
                        <div className="relative">
                            <label className="block text-gray-400 mb-2">Select Gender</label>
                            <div className="flex gap-4">
                                <motion.div
                                    className={`flex-1 relative cursor-pointer rounded-xl border ${
                                        formData.gender === 'male' 
                                        ? 'border-rose-500 bg-rose-500/10' 
                                        : 'border-gray-700/50 hover:border-rose-500/50'
                                    } p-4 transition-all duration-300`}
                                    onClick={() => setFormData({ ...formData, gender: 'male' })}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-full bg-gray-800/50 flex items-center justify-center">
                                            <i className="ri-men-line text-2xl text-rose-500"></i>
                                        </div>
                                        <div>
                                            <h3 className="font-medium text-white">Male</h3>
                                        </div>
                                        <div className={`ml-auto w-5 h-5 rounded-full border-2 ${
                                            formData.gender === 'male' 
                                            ? 'border-rose-500 bg-rose-500' 
                                            : 'border-gray-600'
                                        } flex items-center justify-center`}>
                                            {formData.gender === 'male' && (
                                                <i className="ri-check-line text-white text-sm"></i>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                                
                                <motion.div
                                    className={`flex-1 relative cursor-pointer rounded-xl border ${
                                        formData.gender === 'female' 
                                        ? 'border-rose-500 bg-rose-500/10' 
                                        : 'border-gray-700/50 hover:border-rose-500/50'
                                    } p-4 transition-all duration-300`}
                                    onClick={() => setFormData({ ...formData, gender: 'female' })}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-full bg-gray-800/50 flex items-center justify-center">
                                            <i className="ri-women-line text-2xl text-rose-500"></i>
                                        </div>
                                        <div>
                                            <h3 className="font-medium text-white">Female</h3>
                                        </div>
                                        <div className={`ml-auto w-5 h-5 rounded-full border-2 ${
                                            formData.gender === 'female' 
                                            ? 'border-rose-500 bg-rose-500' 
                                            : 'border-gray-600'
                                        } flex items-center justify-center`}>
                                            {formData.gender === 'female' && (
                                                <i className="ri-check-line text-white text-sm"></i>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                            </div>
                        </div>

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
                        <div className="relative">
                            <motion.div
                                className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 0.4 }}
                            >
                                <i className="ri-lock-password-line"></i>
                            </motion.div>
                            <motion.input
                                whileFocus={{ scale: 1.01 }}
                                id="confirmPassword"
                                name="confirmPassword"
                                type="password"
                                required
                                className="block w-full pl-10 px-4 py-3 bg-gray-800/50 border border-gray-700/50 text-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500/50 backdrop-blur-sm transition-all duration-200 placeholder:text-gray-500"
                                placeholder="Confirm Password"
                                value={formData.confirmPassword}
                                onChange={handleChange}
                            />
                        </div>
                    </div>

                    <div>
                        <motion.button
                            whileHover={{ scale: 1.01, background: 'linear-gradient(to right, #f43f5e, #ec4899)' }}
                            whileTap={{ scale: 0.98 }}
                            type="submit"
                            className="group relative w-full flex justify-center py-3 px-4 border-0 font-medium rounded-xl text-white bg-linear-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-rose-500 shadow-lg shadow-rose-500/30 transition-all duration-200"
                        >
                            Create Account
                        </motion.button>
                    </div>

                    <div className="text-center">
                        <p className="text-sm text-gray-400">
                            Already have an account?{' '}
                            <Link to="/login" className="font-medium text-rose-400 hover:text-rose-300 transition-colors duration-200">
                                Sign in here
                            </Link>
                        </p>
                    </div>
                </form>
            </motion.div>
        </div>
    );
};

export default Register;