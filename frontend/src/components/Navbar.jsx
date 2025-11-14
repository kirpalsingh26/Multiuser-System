import React, { useState, useEffect } from 'react';
import maleAvatar from '../assets/male_avatar.png';
import femaleAvatar from '../assets/female_avatar.png';
import { API_BASE } from '../config/api';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import 'remixicon/fonts/remixicon.css';

const Navbar = () => {
    const [isOpen, setIsOpen] = useState(false);
    const location = useLocation();

    const menuVariants = {
        closed: {
            opacity: 0,
            height: 0,
            transition: {
                duration: 0.3,
                ease: "easeInOut"
            }
        },
        open: {
            opacity: 1,
            height: "auto",
            transition: {
                duration: 0.3,
                ease: "easeInOut"
            }
        }
    };

    const menuItemVariants = {
        closed: { x: -16, opacity: 0 },
        open: i => ({
            x: 0,
            opacity: 1,
            transition: {
                delay: i * 0.1,
                duration: 0.3,
                ease: "easeOut"
            }
        })
    };

    const [user, setUser] = useState(null);

    useEffect(() => {
            const readUser = () => {
                try {
                    const u = JSON.parse(localStorage.getItem('user'));
                    setUser(u);
                } catch (e) {
                    setUser(null);
                }
            };

        // Read initial value
        readUser();

        // Refresh when route changes (user may have logged in/out)
        const unlisten = () => readUser();

        // Also listen to storage events (other tabs)
        const onStorage = (e) => {
            if (e.key === 'user') readUser();
        };

        // listen for same-window updates
        const onUserUpdated = () => readUser();

        window.addEventListener('storage', onStorage);
    window.addEventListener('userUpdated', onUserUpdated);

        return () => {
            window.removeEventListener('storage', onStorage);
            window.removeEventListener('userUpdated', onUserUpdated);
        };
    }, [location]);

    // logout is handled on the Profile page; Navbar only shows Login or Profile link
    const handleLogout = () => {
        // noop (kept for compatibility)
    };

    const commonMenu = [
        { href: "/", text: "Home" },
        { href: "/chat", text: "Chat" },
        { href: "/facetime", text: "FaceTime" },
        { href: "/drawing", text: "Drawing" },
        { href: "/ticktactoegame", text: "Game" }
    ];

    return (
        <motion.div
            className='fixed top-0 w-full bg-black text-white z-50'
            initial={{ y: -100 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
        >
            <div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
                <div className='flex items-center justify-between h-16'>
                    {/* Logo */}
                    <Link to="/">
                        <motion.div
                            className="logo font-bold text-2xl"
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                        >
                            Uni <span className="text-rose-500">Space</span>
                        </motion.div>
                    </Link>


                    {/* Desktop Menu */}
                    <div className="hidden md:flex space-x-8 items-center">
                        {commonMenu.map((item, i) => (
                            <motion.div key={item.text}>
                                <motion.div
                                    className="relative"
                                    whileHover={{ scale: 1.1 }}
                                    whileTap={{ scale: 0.95 }}
                                    initial={{ opacity: 0, y: -20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: i * 0.1, duration: 0.3 }}
                                >
                                    <Link
                                        to={item.href}
                                        className={`${location.pathname === item.href ? 'text-rose-500' : 'text-white'} hover:text-rose-500`}
                                    >
                                        {item.text}
                                    </Link>
                                </motion.div>
                            </motion.div>
                        ))}

                        {/* Auth area */}
                        {!user ? (
                            <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                                <Link to="/login" className="text-white hover:text-rose-500">Login</Link>
                            </motion.div>
                        ) : (
                            <div className="flex items-center space-x-4">
                                <Link to="/profile" className="flex items-center space-x-2">
                                    {/* choose uploaded profilePicture first, then fallback to gender-specific asset, then default */}
                                    <img
                                        src={
                                            (user && user.profilePicture) ? `${API_BASE}/uploads/${user.profilePicture}` :
                                            (user && user.gender === 'female') ? femaleAvatar :
                                            (user && user.gender === 'male') ? maleAvatar :
                                            defaultProfile
                                        }
                                        alt="avatar"
                                        className="w-8 h-8 rounded-full object-cover"
                                    />
                                    <span className="text-white">{user.username || user.email}</span>
                                </Link>
                            </div>
                        )}
                    </div>

                    {/* Mobile Menu Button */}
                    <motion.div
                        className="md:hidden"
                        whileTap={{ scale: 0.9 }}
                    >
                        <motion.button
                            onClick={() => setIsOpen(!isOpen)}
                            className="inline-flex items-center justify-center p-2 rounded-md text-white hover:text-rose-500 hover:bg-black focus:outline-none focus:ring-2 focus:ring-inset focus:ring-white"
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.9 }}
                        >
                            <span className="sr-only">Open main menu</span>
                            <motion.i
                                className={isOpen ? "ri-close-line text-2xl" : "ri-menu-line text-2xl"}
                                initial={false}
                                animate={{ rotate: isOpen ? 180 : 0 }}
                                transition={{ duration: 0.3 }}
                            />
                        </motion.button>
                    </motion.div>
                </div>

                {/* Mobile Menu */}
                <AnimatePresence>
                    {isOpen && (
                        <motion.div
                            className="md:hidden overflow-hidden"
                            initial="closed"
                            animate="open"
                            exit="closed"
                            variants={menuVariants}
                        >
                            <div className="px-2 pt-2 pb-3 space-y-1 sm:px-3">
                                {commonMenu.map((item, i) => (
                                    <motion.div
                                        key={item.text}
                                        variants={menuItemVariants}
                                        custom={i}
                                        whileHover={{ x: 10 }}
                                        whileTap={{ scale: 0.95 }}
                                    >
                                        <Link
                                            to={item.href}
                                            className={`block px-3 py-2 rounded-md text-base font-medium hover:text-rose-500 hover:bg-gray-900 ${location.pathname === item.href ? 'text-rose-500 bg-gray-900' : ''}`}
                                        >
                                            {item.text}
                                        </Link>
                                    </motion.div>
                                ))}

                                {/* Mobile auth buttons */}
                                {!user ? (
                                    <motion.div whileHover={{ x: 10 }} className="mt-2">
                                        <Link to="/login" className={`block px-3 py-2 rounded-md text-base font-medium hover:text-rose-500 hover:bg-gray-900 ${location.pathname === '/login' ? 'text-rose-500 bg-gray-900' : ''}`}>Login</Link>
                                    </motion.div>
                                ) : (
                                    <div className="mt-2">
                                        <Link to="/profile" className="block px-3 py-2 rounded-md text-base font-medium hover:text-rose-500 hover:bg-gray-900">Profile</Link>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </motion.div>
    );
}

export default Navbar;
