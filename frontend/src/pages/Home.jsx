import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
// Showcase GIF assets replacing large emoji icons
import chatGif from '../assets/Chat.gif';
import videoCallGif from '../assets/Video call.gif';
import drawingGif from '../assets/drawing.gif';
import ticTacToeGif from '../assets/Tic Tac Toe.gif';
import loadingGif from '../assets/loading.gif';

// Decorative floating orb
const AnimatedOrb = () => (
  <motion.div
    initial={{ scale: 0.85, opacity: 0 }}
    animate={{ scale: [0.85, 1, 0.97, 1], opacity: 1, rotate: [0, 20, -10, 0] }}
    transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
  className="absolute -top-40 -right-40 w-md h-md rounded-full bg-[radial-gradient(circle_at_35%_35%,rgba(6,182,212,0.55),rgba(6,182,212,0)_60%),radial-gradient(circle_at_70%_70%,rgba(99,102,241,0.5),rgba(99,102,241,0)_65%)] blur-3xl opacity-30 pointer-events-none"
  />
);

// Reusable feature card
const FeatureCard = ({ icon, title, text, delay = 0 }) => (
  <motion.div
    initial={{ y: 50, opacity: 0, rotateX: 15 }}
    whileInView={{ y: 0, opacity: 1, rotateX: 0 }}
    viewport={{ once: true, amount: 0.35 }}
    transition={{ delay, type: 'spring', stiffness: 100, damping: 20 }}
    whileHover={{ y: -10, scale: 1.02, rotateX: 2 }}
    whileTap={{ scale: 0.98 }}
    className="relative group bg-gray-900/70 backdrop-blur-xl border border-gray-800 rounded-2xl p-6 flex flex-col gap-3 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.5)] hover:shadow-[0_20px_40px_-8px_rgba(6,182,212,0.3)] transition-all duration-500 overflow-hidden"
  >
    <motion.div 
      className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 bg-linear-to-br from-cyan-500/10 via-transparent to-purple-500/20"
      transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
    />
    <motion.div 
      layout 
      className="w-12 h-12 flex items-center justify-center rounded-xl bg-linear-to-br from-cyan-500 to-indigo-600 text-white text-2xl shadow-lg shadow-cyan-500/30"
      whileHover={{ rotate: [0, -10, 10, 0], scale: 1.1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    >
      {icon}
    </motion.div>
    <h3 className="text-lg font-semibold tracking-tight text-white relative z-10">{title}</h3>
    <p className="text-sm text-gray-400 leading-relaxed relative z-10">{text}</p>
    <motion.span 
      initial={{ width: 0 }} 
      whileInView={{ width: '42%' }} 
      viewport={{ once: true }}
      transition={{ delay: delay + 0.35, duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }} 
      className="h-0.5 mt-auto bg-linear-to-r from-cyan-500 to-indigo-500 rounded-full relative z-10" 
    />
  </motion.div>
);

const Home = () => {
  const prefersReducedMotion = useReducedMotion();
  // Stats animation
  const stats = [
    { label: 'Messages Sent', value: 128450 },
    { label: 'Minutes of Calls', value: 52310 },
    { label: 'Collab Sessions', value: 3842 },
    { label: 'Active Users', value: 2917 }
  ];
  const [displayStats, setDisplayStats] = useState(stats.map(() => 0));
  useEffect(() => {
    const duration = 1700;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      setDisplayStats(stats.map(s => Math.round(s.value * progress)));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, []);

  // Testimonials carousel
  const testimonials = [
    { name: 'Aisha', role: 'Product Manager', text: 'Unified experience reduced context switching. Reactions & calls are silky smooth.' },
    { name: 'Carlos', role: 'Engineer', text: 'Low latency & a premium feel. Real-time drawing collaboration is addictive.' },
    { name: 'Mei', role: 'Designer', text: 'Tasteful motion & depth keep users engaged longer without overwhelm.' }
  ];
  const [testimonialIndex, setTestimonialIndex] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTestimonialIndex(i => (i + 1) % testimonials.length), 5500);
    return () => clearInterval(id);
  }, [testimonials.length]);

  // FAQs
  const faqs = [
    { q: 'Is it mobile friendly?', a: 'Yes. Adaptive panels & touch gestures optimize real‑time messaging and calls.' },
    { q: 'Screen sharing supported?', a: 'Video calls support dynamic screen track replacement with graceful fallback.' },
    { q: 'Image messaging?', a: 'Client-side compression accelerates image sharing and a lightbox shows full detail.' },
    { q: 'Avatar fallback chain?', a: 'Profile picture → gender default → generated DiceBear avatar ensures identity.' }
  ];
  const [openFaq, setOpenFaq] = useState(null);
  // GIF load states for skeletons
  const [gifLoaded, setGifLoaded] = useState({ chat: false, video: false, drawing: false, game: false });
  const handleGifLoad = (key) => setGifLoaded(g => ({ ...g, [key]: true }));

  return (
    <div className="relative min-h-screen overflow-hidden bg-neutral-950 text-gray-100 flex flex-col">
      {/* Animated gradient background */}
      <div className="fixed inset-0 -z-20 overflow-hidden">
        <motion.div
          animate={{
            background: [
              'radial-gradient(circle at 20% 50%, rgba(6, 182, 212, 0.15) 0%, transparent 50%), radial-gradient(circle at 80% 80%, rgba(139, 92, 246, 0.15) 0%, transparent 50%)',
              'radial-gradient(circle at 80% 20%, rgba(6, 182, 212, 0.15) 0%, transparent 50%), radial-gradient(circle at 20% 80%, rgba(139, 92, 246, 0.15) 0%, transparent 50%)',
              'radial-gradient(circle at 50% 80%, rgba(6, 182, 212, 0.15) 0%, transparent 50%), radial-gradient(circle at 50% 20%, rgba(139, 92, 246, 0.15) 0%, transparent 50%)',
              'radial-gradient(circle at 20% 50%, rgba(6, 182, 212, 0.15) 0%, transparent 50%), radial-gradient(circle at 80% 80%, rgba(139, 92, 246, 0.15) 0%, transparent 50%)'
            ]
          }}
          transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-0"
        />
        <motion.div
          animate={{
            background: [
              'radial-gradient(circle at 70% 30%, rgba(16, 185, 129, 0.1) 0%, transparent 50%)',
              'radial-gradient(circle at 30% 70%, rgba(16, 185, 129, 0.1) 0%, transparent 50%)',
              'radial-gradient(circle at 70% 70%, rgba(16, 185, 129, 0.1) 0%, transparent 50%)',
              'radial-gradient(circle at 70% 30%, rgba(16, 185, 129, 0.1) 0%, transparent 50%)'
            ]
          }}
          transition={{ duration: 15, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-0"
        />
      </div>
      <AnimatedOrb />
      
      {/* Hero */}
      <section className="relative pt-20 sm:pt-28 md:pt-32 pb-16 sm:pb-20 md:pb-28 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto w-full">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_center,rgba(28,28,40,0.9)_0%,rgba(10,10,14,1)_70%)]" />
        
        {/* Animated grid pattern */}
        <div className="absolute inset-0 -z-10 opacity-[0.015]">
          <div className="absolute inset-0" style={{ 
            backgroundImage: 'linear-gradient(rgba(6,182,212,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.3) 1px, transparent 1px)',
            backgroundSize: '50px 50px'
          }} />
        </div>
        
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
          className="max-w-3xl mx-auto text-center"
        >
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.6 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-linear-to-r from-cyan-500/10 to-indigo-500/10 border border-cyan-500/20 backdrop-blur-sm mb-6"
          >
            <motion.span 
              className="w-2 h-2 rounded-full bg-cyan-400"
              animate={{ 
                scale: [1, 1.2, 1],
                opacity: [1, 0.5, 1]
              }}
              transition={{ duration: 2, repeat: Infinity }}
            />
            <span className="text-xs sm:text-sm text-cyan-300 font-medium">Next-Generation Communication Platform</span>
          </motion.div>
          <motion.h1
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ delay: 0.15, type: 'spring', stiffness: 100, damping: 20 }}
            className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight bg-linear-to-r from-cyan-400 via-emerald-400 to-violet-500 bg-clip-text text-transparent drop-shadow-[0_4px_20px_rgba(0,0,0,0.4)] px-4 sm:px-0"
          >
            Elevate Your Real‑Time Experience
          </motion.h1>
          <motion.p
            initial={{ y: 22, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.7, ease: [0.25, 0.1, 0.25, 1] }}
            className="mt-4 sm:mt-6 text-base sm:text-lg md:text-xl text-gray-400 leading-relaxed px-4 sm:px-0"
          >
            Unified chat, calls, collaborative canvas and presence — one modern platform with a professional, engaging UI.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65, duration: 0.6 }}
            className="mt-6 sm:mt-8 md:mt-10 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 sm:gap-4 px-4 sm:px-0"
          >
            <motion.button
              whileHover={{ scale: 1.05, boxShadow: '0 0 32px -4px rgba(6,182,212,0.7)', y: -2 }}
              whileTap={{ scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className="w-full sm:w-auto px-6 sm:px-7 py-3 rounded-full font-semibold text-sm md:text-base bg-linear-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-white shadow-lg shadow-cyan-600/30 border border-cyan-400/40 backdrop-blur"
              onClick={() => window.location.assign('/chat')}
            >
              Start Messaging
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className="w-full sm:w-auto px-6 sm:px-7 py-3 rounded-full font-semibold text-sm md:text-base bg-gray-800 hover:bg-gray-700 text-gray-100 border border-gray-700/70 backdrop-blur hover:border-gray-600"
              onClick={() => window.location.assign('/facetime')}
            >
              Launch a Call
            </motion.button>
          </motion.div>
          <motion.ul
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ delay: 0.9, duration: 0.7, ease: [0.25, 0.1, 0.25, 1] }}
            className="mt-8 sm:mt-12 md:mt-14 grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-4 text-sm px-4 sm:px-0"
          >
            {['Realtime presence', 'Peer video', 'Emoji reactions', 'Optimized media'].map((item, index) => (
              <motion.li
                key={item}
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ 
                  delay: 1 + index * 0.1,
                  type: 'spring',
                  stiffness: 100,
                  damping: 20
                }}
                whileHover={{ 
                  scale: 1.05, 
                  y: -3,
                  transition: { type: 'spring', stiffness: 400, damping: 25 }
                }}
                className="flex items-center gap-2 bg-gray-900/50 border border-gray-800 rounded-xl px-4 py-3 backdrop-blur-sm shadow-inner hover:bg-gray-900/70 hover:border-gray-700 hover:shadow-[0_4px_12px_-2px_rgba(6,182,212,0.2)] transition-all duration-300 cursor-pointer"
              >
                <motion.span 
                  className="text-cyan-400 text-lg"
                  animate={{ 
                    scale: [1, 1.2, 1],
                    opacity: [1, 0.7, 1]
                  }}
                  transition={{ 
                    duration: 2,
                    repeat: Infinity,
                    delay: index * 0.2,
                    ease: 'easeInOut'
                  }}
                >
                  •
                </motion.span>
                <span className="text-gray-300 font-medium tracking-tight">{item}</span>
              </motion.li>
            ))}
          </motion.ul>
        </motion.div>
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <motion.div
            className="absolute left-10 top-10 w-40 h-40 rounded-3xl bg-linear-to-br from-indigo-600/20 to-purple-600/20 blur-2xl"
            animate={{ 
              y: [0, -15, 0], 
              rotate: [0, 12, -8, 0],
              scale: [1, 1.1, 1]
            }}
            transition={{ duration: 12, repeat: Infinity, ease: [0.45, 0.05, 0.55, 0.95] }}
          />
          <motion.div
            className="absolute right-12 bottom-8 w-52 h-52 rounded-full bg-linear-to-tr from-emerald-600/15 to-cyan-500/15 blur-3xl"
            animate={{ 
              y: [0, 20, 0], 
              scale: [1, 1.15, 1],
              opacity: [0.6, 0.9, 0.6]
            }}
            transition={{ duration: 14, repeat: Infinity, ease: [0.45, 0.05, 0.55, 0.95] }}
          />
          <motion.div
            className="absolute left-1/2 top-1/2 w-64 h-64 rounded-full bg-linear-to-br from-violet-600/10 to-fuchsia-600/10 blur-3xl"
            animate={{ 
              x: [-100, 100, -100],
              y: [-50, 50, -50],
              scale: [1, 1.2, 1]
            }}
            transition={{ duration: 18, repeat: Infinity, ease: [0.45, 0.05, 0.55, 0.95] }}
          />
        </div>
      </section>

      {/* Stats */}
      <section className="relative py-8 sm:py-10 md:py-16 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto w-full">
        {/* Decorative line */}
        <motion.div 
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.2, ease: [0.25, 0.1, 0.25, 1] }}
          className="h-px w-full bg-linear-to-r from-transparent via-cyan-500/30 to-transparent mb-12"
        />
        
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8 }}
          className="grid gap-4 sm:gap-6 grid-cols-2 lg:grid-cols-4"
        >
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              whileInView={{ scale: 1, opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ 
                delay: 0.1 + i * 0.08, 
                type: 'spring', 
                stiffness: 100, 
                damping: 20 
              }}
              whileHover={{ 
                scale: 1.05, 
                y: -5,
                transition: { type: 'spring', stiffness: 400, damping: 25 }
              }}
              className="relative overflow-hidden rounded-xl sm:rounded-2xl border border-gray-800 bg-gray-900/60 backdrop-blur-xl p-4 sm:p-6 flex flex-col group cursor-pointer"
            >
              {/* Animated border gradient */}
              <motion.div 
                className="absolute inset-0 opacity-0 group-hover:opacity-100"
                transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
              >
                <div className="absolute inset-0 rounded-xl sm:rounded-2xl bg-linear-to-r from-cyan-500/20 via-purple-500/20 to-cyan-500/20 blur-xl" />
              </motion.div>
              
              <motion.div 
                className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-linear-to-br from-cyan-500/10 via-transparent to-purple-500/15"
                transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
              />
              
              {/* Icon */}
              <motion.div 
                className="absolute top-3 right-3 text-cyan-400/20 text-2xl"
                initial={{ rotate: 0, scale: 0.8 }}
                whileHover={{ rotate: 360, scale: 1 }}
                transition={{ duration: 0.6 }}
              >
                {['📊', '📞', '🤝', '👥'][i]}
              </motion.div>
              
              <motion.div 
                className="text-2xl sm:text-3xl md:text-4xl font-bold bg-linear-to-r from-cyan-400 to-indigo-500 bg-clip-text text-transparent tracking-tight relative z-10"
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.3 + i * 0.1, type: 'spring', stiffness: 150, damping: 20 }}
              >
                {displayStats[i].toLocaleString()}
              </motion.div>
              <div className="mt-2 text-xs uppercase tracking-wider text-gray-400 font-medium relative z-10">{s.label}</div>
              
              {/* Progress indicator */}
              <motion.div 
                className="mt-3 h-1 bg-gray-800 rounded-full overflow-hidden relative z-10"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
              >
                <motion.div 
                  className="h-full bg-linear-to-r from-cyan-500 to-indigo-500"
                  initial={{ width: '0%' }}
                  whileInView={{ width: `${60 + i * 10}%` }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.5 + i * 0.1, duration: 1, ease: [0.25, 0.1, 0.25, 1] }}
                />
              </motion.div>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Feature grid */}
      <section className="relative py-8 sm:py-12 md:py-20 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto w-full">
        {/* Section header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12 sm:mb-16"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="inline-block px-4 py-1.5 rounded-full bg-linear-to-r from-cyan-500/10 to-purple-500/10 border border-cyan-500/20 backdrop-blur-sm mb-4"
          >
            <span className="text-xs sm:text-sm text-cyan-300 font-medium">Core Features</span>
          </motion.div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold bg-linear-to-r from-white via-cyan-100 to-white bg-clip-text text-transparent">
            Everything You Need
          </h2>
          <p className="mt-3 text-sm sm:text-base text-gray-400 max-w-2xl mx-auto">
            Powerful tools designed to enhance collaboration and productivity
          </p>
        </motion.div>
        
        <div className="grid gap-4 sm:gap-6 md:gap-8 lg:gap-10 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          <FeatureCard icon="💬" title="Real‑Time Chat" text="Fast messaging with reactions, presence, typing status & image attachments." delay={0.1} />
          <FeatureCard icon="📹" title="Video Calling" text="Peer connections, screen sharing & live emoji reactions with speaker highlights." delay={0.2} />
          <FeatureCard icon="🎨" title="Collaborative Drawing" text="Create together in real time with expressive, low-latency canvas interactions." delay={0.3} />
          <FeatureCard icon="🧩" title="Modular Design" text="Extensible components & clean separation streamline iteration." delay={0.4} />
          <FeatureCard icon="⚡" title="Performance" text="Lazy loading & compression keep experiences responsive across devices." delay={0.5} />
          <FeatureCard icon="🔐" title="Secure Foundation" text="Token auth & guarded socket events prepare privacy enhancements." delay={0.6} />
        </div>
      </section>

      {/* Feature Showcases with alternating layout */}
      <section className="relative py-12 sm:py-16 md:py-28 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto w-full space-y-16 sm:space-y-24 md:space-y-32">
        {/* Section divider */}
        <motion.div 
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.2, ease: [0.25, 0.1, 0.25, 1] }}
          className="h-px w-full bg-linear-to-r from-transparent via-cyan-500/30 to-transparent mb-12"
        />
        
        {/* Chat Feature */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          className="grid md:grid-cols-2 gap-6 sm:gap-8 md:gap-12 items-center"
        >
          {/* Image Left */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="relative group perspective-[1000px]"
          >
            <motion.div 
              className="relative rounded-2xl overflow-hidden border border-gray-800 bg-gray-900/50 backdrop-blur-xl shadow-2xl aspect-4/3"
              whileHover={{ 
                rotateY: -8, 
                rotateX: 5,
                scale: 1.05,
                z: 50
              }}
              transition={{ 
                type: 'spring', 
                stiffness: 300, 
                damping: 25 
              }}
              style={{ transformStyle: 'preserve-3d' }}
            >
              {/* Animated border glow */}
              <motion.div 
                className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100"
                transition={{ duration: 0.5 }}
              >
                <div className="absolute inset-0 rounded-2xl bg-linear-to-r from-cyan-500/40 via-purple-500/40 to-cyan-500/40 blur-xl" />
              </motion.div>
              
              <motion.div
                className="absolute inset-0 bg-linear-to-br from-cyan-500/20 via-transparent to-purple-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
              />
              
              {/* Floating particles */}
              <motion.div
                className="absolute top-1/4 left-1/4 w-2 h-2 rounded-full bg-cyan-400/60"
                animate={{ 
                  y: [-10, 10, -10],
                  x: [-5, 5, -5],
                  opacity: [0.3, 0.7, 0.3]
                }}
                transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
              />
              <motion.div
                className="absolute bottom-1/3 right-1/4 w-1.5 h-1.5 rounded-full bg-purple-400/60"
                animate={{ 
                  y: [10, -10, 10],
                  x: [5, -5, 5],
                  opacity: [0.4, 0.8, 0.4]
                }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
              />
              
              <motion.div className="absolute inset-0 flex items-center justify-center" aria-label="Animated preview: Real-Time Chat" role="img">
                {!gifLoaded.chat && (
                  <motion.div
                    className="absolute w-[60%] h-[60%] rounded-xl bg-gray-800/40 backdrop-blur flex items-center justify-center overflow-hidden"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <motion.img src={loadingGif} alt="Loading" className="w-10 h-10 opacity-60" aria-hidden draggable={false} />
                    <motion.div
                      className="absolute inset-0 bg-linear-to-r from-gray-700/10 via-gray-600/10 to-gray-700/10"
                      animate={prefersReducedMotion ? {} : { x: ['-100%', '100%'] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                      style={{ backgroundSize: '200% 100%' }}
                    />
                  </motion.div>
                )}
                <motion.img
                  src={chatGif}
                  alt="Animated preview of real-time chat messaging interface"
                  loading="lazy"
                  decoding="async"
                  fetchPriority="high"
                  onLoad={() => handleGifLoad('chat')}
                  className={`w-[72%] h-[72%] object-contain select-none pointer-events-none ${gifLoaded.chat ? 'opacity-100' : 'opacity-0'}`}
                  animate={prefersReducedMotion ? { scale: 1, rotate: 0 } : { scale: [1, 1.06, 1], rotate: [0, 4, -4, 0] }}
                  transition={{ duration: 4, repeat: prefersReducedMotion ? 0 : Infinity, ease: 'easeInOut' }}
                  draggable={false}
                />
              </motion.div>
              {/* Decorative elements */}
              <motion.div
                className="absolute top-4 right-4 w-20 h-20 rounded-full bg-cyan-500/20 blur-2xl"
                animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0.8, 0.5] }}
                transition={{ duration: 3, repeat: Infinity }}
              />
              {/* Shine effect */}
              <motion.div
                className="absolute inset-0 bg-linear-to-br from-white/0 via-white/10 to-white/0 opacity-0 group-hover:opacity-100"
                initial={{ x: '-100%', y: '-100%' }}
                whileHover={{ x: '100%', y: '100%' }}
                transition={{ duration: 0.6 }}
              />
            </motion.div>
          </motion.div>

          {/* Text Right */}
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
            className="space-y-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.4, duration: 0.6 }}
            >
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 mb-4"
              >
                <span className="text-xs font-medium text-cyan-400">MESSAGING</span>
              </motion.div>
              
              <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold bg-linear-to-r from-cyan-400 to-emerald-400 bg-clip-text text-transparent mb-3 sm:mb-4">
                Real-Time Chat
              </h3>
              <p className="text-gray-400 text-base sm:text-lg leading-relaxed mb-4 sm:mb-6">
                Experience lightning-fast messaging with instant delivery and read receipts. Our chat system supports rich media, emoji reactions, and real-time presence indicators so you always know who's online.
              </p>
              <ul className="space-y-2 sm:space-y-3">
                {[
                  'Instant message delivery with WebSocket technology',
                  'Rich emoji reactions & GIF support',
                  'Real-time typing indicators',
                  'Image & file sharing with drag-and-drop',
                  'Smart notifications & message threads'
                ].map((feature, idx) => (
                  <motion.li
                    key={idx}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.5 + idx * 0.1, duration: 0.5 }}
                    className="flex items-start gap-2 sm:gap-3 text-gray-300 text-sm sm:text-base"
                  >
                    <span className="text-cyan-400 mt-0.5 sm:mt-1 shrink-0">✓</span>
                    <span>{feature}</span>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* FaceTime Feature - Reversed */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          className="grid md:grid-cols-2 gap-8 md:gap-12 items-center"
        >
          {/* Text Left */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
            className="space-y-6 md:order-1"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.4, duration: 0.6 }}
            >
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 mb-4"
              >
                <span className="text-xs font-medium text-indigo-400">VIDEO</span>
              </motion.div>
              
              <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold bg-linear-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent mb-3 sm:mb-4">
                Video Calling
              </h3>
              <p className="text-gray-400 text-base sm:text-lg leading-relaxed mb-4 sm:mb-6">
                Crystal-clear HD video calls with screen sharing capabilities. Connect face-to-face with colleagues, friends, and family with our robust peer-to-peer video technology that adapts to your network conditions.
              </p>
              <ul className="space-y-2 sm:space-y-3">
                {[
                  'HD video & audio with adaptive quality',
                  'Screen sharing with full control',
                  'Active speaker detection & highlighting',
                  'Virtual backgrounds & filters',
                  'Record calls for future reference'
                ].map((feature, idx) => (
                  <motion.li
                    key={idx}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.5 + idx * 0.1, duration: 0.5 }}
                    className="flex items-start gap-2 sm:gap-3 text-gray-300 text-sm sm:text-base"
                  >
                    <span className="text-indigo-400 mt-0.5 sm:mt-1 shrink-0">✓</span>
                    <span>{feature}</span>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </motion.div>

          {/* Image Right */}
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="relative group md:order-2 perspective-[1000px]"
          >
            <motion.div 
              className="relative rounded-2xl overflow-hidden border border-gray-800 bg-gray-900/50 backdrop-blur-xl shadow-2xl aspect-4/3"
              whileHover={{ 
                rotateY: 8, 
                rotateX: 5,
                scale: 1.05,
                z: 50
              }}
              transition={{ 
                type: 'spring', 
                stiffness: 300, 
                damping: 25 
              }}
              style={{ transformStyle: 'preserve-3d' }}
            >
              <motion.div
                className="absolute inset-0 bg-linear-to-br from-indigo-500/20 via-transparent to-purple-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
              />
              <motion.div className="absolute inset-0 flex items-center justify-center" aria-label="Animated preview: Video Calling" role="img">
                {!gifLoaded.video && (
                  <motion.div
                    className="absolute w-[60%] h-[60%] rounded-xl bg-gray-800/40 backdrop-blur flex items-center justify-center overflow-hidden"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <motion.img src={loadingGif} alt="Loading" className="w-10 h-10 opacity-60" aria-hidden draggable={false} />
                    <motion.div
                      className="absolute inset-0 bg-linear-to-r from-gray-700/10 via-gray-600/10 to-gray-700/10"
                      animate={prefersReducedMotion ? {} : { x: ['-100%', '100%'] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                      style={{ backgroundSize: '200% 100%' }}
                    />
                  </motion.div>
                )}
                <motion.img
                  src={videoCallGif}
                  alt="Animated preview of video calling session interface"
                  loading="lazy"
                  decoding="async"
                  onLoad={() => handleGifLoad('video')}
                  className={`w-[72%] h-[72%] object-contain select-none pointer-events-none ${gifLoaded.video ? 'opacity-100' : 'opacity-0'}`}
                  animate={prefersReducedMotion ? { scale: 1, rotate: 0 } : { scale: [1, 1.06, 1], rotate: [0, -4, 4, 0] }}
                  transition={{ duration: 4, repeat: prefersReducedMotion ? 0 : Infinity, ease: 'easeInOut' }}
                  draggable={false}
                />
              </motion.div>
              <motion.div
                className="absolute bottom-4 left-4 w-24 h-24 rounded-full bg-indigo-500/20 blur-2xl"
                animate={{ scale: [1, 1.3, 1], opacity: [0.5, 0.8, 0.5] }}
                transition={{ duration: 3, repeat: Infinity, delay: 0.5 }}
              />
              {/* Shine effect */}
              <motion.div
                className="absolute inset-0 bg-linear-to-br from-white/0 via-white/10 to-white/0 opacity-0 group-hover:opacity-100"
                initial={{ x: '100%', y: '-100%' }}
                whileHover={{ x: '-100%', y: '100%' }}
                transition={{ duration: 0.6 }}
              />
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Drawing Feature */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          className="grid md:grid-cols-2 gap-8 md:gap-12 items-center"
        >
          {/* Image Left */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="relative group perspective-[1000px]"
          >
            <motion.div 
              className="relative rounded-2xl overflow-hidden border border-gray-800 bg-gray-900/50 backdrop-blur-xl shadow-2xl aspect-4/3"
              whileHover={{ 
                rotateY: -8, 
                rotateX: 5,
                scale: 1.05,
                z: 50
              }}
              transition={{ 
                type: 'spring', 
                stiffness: 300, 
                damping: 25 
              }}
              style={{ transformStyle: 'preserve-3d' }}
            >
              <motion.div
                className="absolute inset-0 bg-linear-to-br from-pink-500/20 via-transparent to-orange-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
              />
              <motion.div className="absolute inset-0 flex items-center justify-center" aria-label="Animated preview: Collaborative Drawing" role="img">
                {!gifLoaded.drawing && (
                  <motion.div
                    className="absolute w-[60%] h-[60%] rounded-xl bg-gray-800/40 backdrop-blur flex items-center justify-center overflow-hidden"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <motion.img src={loadingGif} alt="Loading" className="w-10 h-10 opacity-60" aria-hidden draggable={false} />
                    <motion.div
                      className="absolute inset-0 bg-linear-to-r from-gray-700/10 via-gray-600/10 to-gray-700/10"
                      animate={prefersReducedMotion ? {} : { x: ['-100%', '100%'] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                      style={{ backgroundSize: '200% 100%' }}
                    />
                  </motion.div>
                )}
                <motion.img
                  src={drawingGif}
                  alt="Animated preview of collaborative drawing canvas interface"
                  loading="lazy"
                  decoding="async"
                  onLoad={() => handleGifLoad('drawing')}
                  className={`w-[72%] h-[72%] object-contain select-none pointer-events-none ${gifLoaded.drawing ? 'opacity-100' : 'opacity-0'}`}
                  animate={prefersReducedMotion ? { scale: 1, rotate: 0 } : { scale: [1, 1.06, 1], rotate: [0, 8, -8, 0] }}
                  transition={{ duration: 4, repeat: prefersReducedMotion ? 0 : Infinity, ease: 'easeInOut' }}
                  draggable={false}
                />
              </motion.div>
              <motion.div
                className="absolute top-1/2 right-8 w-16 h-16 rounded-full bg-pink-500/20 blur-xl"
                animate={{ y: [-20, 20, -20], opacity: [0.5, 0.8, 0.5] }}
                transition={{ duration: 3, repeat: Infinity }}
              />
              {/* Shine effect */}
              <motion.div
                className="absolute inset-0 bg-linear-to-br from-white/0 via-white/10 to-white/0 opacity-0 group-hover:opacity-100"
                initial={{ x: '-100%', y: '-100%' }}
                whileHover={{ x: '100%', y: '100%' }}
                transition={{ duration: 0.6 }}
              />
            </motion.div>
          </motion.div>

          {/* Text Right */}
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
            className="space-y-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.4, duration: 0.6 }}
            >
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/10 border border-pink-500/20 mb-4"
              >
                <span className="text-xs font-medium text-pink-400">CREATIVE</span>
              </motion.div>
              
              <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold bg-linear-to-r from-pink-400 to-orange-400 bg-clip-text text-transparent mb-3 sm:mb-4">
                Collaborative Drawing
              </h3>
              <p className="text-gray-400 text-base sm:text-lg leading-relaxed mb-4 sm:mb-6">
                Unleash your creativity with our real-time collaborative canvas. Perfect for brainstorming, teaching, or just having fun. Multiple users can draw simultaneously with zero lag and full artistic control.
              </p>
              <ul className="space-y-2 sm:space-y-3">
                {[
                  'Real-time collaborative canvas with multi-user support',
                  'Professional drawing tools & brushes',
                  'Layer management & undo/redo',
                  'Export your creations as high-quality images',
                  'Responsive pen pressure & smooth strokes'
                ].map((feature, idx) => (
                  <motion.li
                    key={idx}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.5 + idx * 0.1, duration: 0.5 }}
                    className="flex items-start gap-2 sm:gap-3 text-gray-300 text-sm sm:text-base"
                  >
                    <span className="text-pink-400 mt-0.5 sm:mt-1 shrink-0">✓</span>
                    <span>{feature}</span>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Game Feature - Reversed */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          className="grid md:grid-cols-2 gap-8 md:gap-12 items-center"
        >
          {/* Text Left */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
            className="space-y-6 md:order-1"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.4, duration: 0.6 }}
            >
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4"
              >
                <span className="text-xs font-medium text-emerald-400">ENTERTAINMENT</span>
              </motion.div>
              
              <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold bg-linear-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent mb-3 sm:mb-4">
                Interactive Gaming
              </h3>
              <p className="text-gray-400 text-base sm:text-lg leading-relaxed mb-4 sm:mb-6">
                Take a break and challenge your friends to exciting multiplayer games. Our gaming platform offers smooth gameplay, real-time synchronization, and a growing library of fun interactive experiences.
              </p>
              <ul className="space-y-2 sm:space-y-3">
                {[
                  'Multiplayer gaming with real-time sync',
                  'Tic-tac-toe, puzzles & strategy games',
                  'Matchmaking & friend invitations',
                  'Leaderboards & achievement tracking',
                  'Low-latency gameplay for competitive fun'
                ].map((feature, idx) => (
                  <motion.li
                    key={idx}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.5 + idx * 0.1, duration: 0.5 }}
                    className="flex items-start gap-2 sm:gap-3 text-gray-300 text-sm sm:text-base"
                  >
                    <span className="text-emerald-400 mt-0.5 sm:mt-1 shrink-0">✓</span>
                    <span>{feature}</span>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </motion.div>

          {/* Image Right */}
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="relative group md:order-2 perspective-[1000px]"
          >
            <motion.div 
              className="relative rounded-2xl overflow-hidden border border-gray-800 bg-gray-900/50 backdrop-blur-xl shadow-2xl aspect-4/3"
              whileHover={{ 
                rotateY: 8, 
                rotateX: 5,
                scale: 1.05,
                z: 50
              }}
              transition={{ 
                type: 'spring', 
                stiffness: 300, 
                damping: 25 
              }}
              style={{ transformStyle: 'preserve-3d' }}
            >
              <motion.div
                className="absolute inset-0 bg-linear-to-br from-emerald-500/20 via-transparent to-teal-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
              />
              <motion.div className="absolute inset-0 flex items-center justify-center" aria-label="Animated preview: Interactive Gaming" role="img">
                {!gifLoaded.game && (
                  <motion.div
                    className="absolute w-[60%] h-[60%] rounded-xl bg-gray-800/40 backdrop-blur flex items-center justify-center overflow-hidden"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <motion.img src={loadingGif} alt="Loading" className="w-10 h-10 opacity-60" aria-hidden draggable={false} />
                    <motion.div
                      className="absolute inset-0 bg-linear-to-r from-gray-700/10 via-gray-600/10 to-gray-700/10"
                      animate={prefersReducedMotion ? {} : { x: ['-100%', '100%'] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                      style={{ backgroundSize: '200% 100%' }}
                    />
                  </motion.div>
                )}
                <motion.img
                  src={ticTacToeGif}
                  alt="Animated preview of interactive gaming tic-tac-toe interface"
                  loading="lazy"
                  decoding="async"
                  onLoad={() => handleGifLoad('game')}
                  className={`w-[72%] h-[72%] object-contain select-none pointer-events-none ${gifLoaded.game ? 'opacity-100' : 'opacity-0'}`}
                  animate={prefersReducedMotion ? { scale: 1, rotate: 0 } : { scale: [1, 1.08, 1], rotate: [0, 12, -12, 0] }}
                  transition={{ duration: 4, repeat: prefersReducedMotion ? 0 : Infinity, ease: 'easeInOut' }}
                  draggable={false}
                />
              </motion.div>
              <motion.div
                className="absolute top-8 left-8 w-20 h-20 rounded-full bg-emerald-500/20 blur-2xl"
                animate={{ scale: [1, 1.4, 1], opacity: [0.5, 0.8, 0.5] }}
                transition={{ duration: 3, repeat: Infinity, delay: 0.3 }}
              />
              {/* Shine effect */}
              <motion.div
                className="absolute inset-0 bg-linear-to-br from-white/0 via-white/10 to-white/0 opacity-0 group-hover:opacity-100"
                initial={{ x: '100%', y: '-100%' }}
                whileHover={{ x: '-100%', y: '100%' }}
                transition={{ duration: 0.6 }}
              />
            </motion.div>
          </motion.div>
        </motion.div>
      </section>

      {/* Showcase */}
      <section className="relative py-10 sm:py-14 md:py-24 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto w-full">
        {/* Decorative elements */}
        <div className="absolute top-1/4 left-0 w-72 h-72 bg-indigo-500/5 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-0 w-72 h-72 bg-cyan-500/5 rounded-full blur-3xl" />
        
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12 sm:mb-16"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="inline-block px-4 py-1.5 rounded-full bg-linear-to-r from-indigo-500/10 to-cyan-500/10 border border-indigo-500/20 backdrop-blur-sm mb-4"
          >
            <span className="text-xs sm:text-sm text-indigo-300 font-medium">Why Choose Us</span>
          </motion.div>
          
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.7 }}
            className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4 bg-linear-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent"
          >
            Platform Highlights
          </motion.h2>
          
          <p className="text-sm sm:text-base text-gray-400 max-w-2xl mx-auto">
            Built with performance and user experience in mind
          </p>
        </motion.div>
        <div className="grid md:grid-cols-2 gap-6 sm:gap-8 md:gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -45 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
            className="flex flex-col gap-4"
          >
            {[
              { t: 'Live Presence', d: 'Real‑time indicators keep teams responsive.' },
              { t: 'Active Speaker', d: 'Dynamic borders & pulsing rings direct attention.' },
              { t: 'Optimized Attachments', d: 'Client compression accelerates sharing.' },
              { t: 'Adaptive Layout', d: 'Mobile‑first transitions emulate native apps.' }
            ].map((item, i) => (
              <motion.div
                key={item.t}
                initial={{ opacity: 0, x: -30, y: 20 }}
                whileInView={{ opacity: 1, x: 0, y: 0 }}
                viewport={{ once: true }}
                transition={{ 
                  delay: 0.15 + i * 0.1, 
                  type: 'spring', 
                  stiffness: 100, 
                  damping: 20 
                }}
                whileHover={{ 
                  x: 5, 
                  scale: 1.02,
                  transition: { type: 'spring', stiffness: 400, damping: 25 }
                }}
                className="group border border-gray-800 rounded-xl p-4 sm:p-5 bg-gray-900/50 backdrop-blur-sm relative overflow-hidden cursor-pointer"
              >
                <motion.div 
                  className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-linear-to-r from-cyan-500/15 to-indigo-600/15"
                  transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
                />
                <h3 className="relative font-semibold text-white text-sm tracking-tight flex items-center gap-2 z-10">
                  <motion.span 
                    className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_0_4px_rgba(6,182,212,0.25)]"
                    animate={{ 
                      boxShadow: [
                        '0_0_0_4px_rgba(6,182,212,0.25)',
                        '0_0_0_6px_rgba(6,182,212,0.4)',
                        '0_0_0_4px_rgba(6,182,212,0.25)'
                      ]
                    }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  {item.t}
                </h3>
                <p className="relative mt-2 text-xs sm:text-sm text-gray-400 leading-relaxed z-10">{item.d}</p>
              </motion.div>
            ))}
          </motion.div>
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
            className="relative rounded-2xl border border-gray-800 bg-gray-900/60 backdrop-blur-xl p-6 h-[280px] sm:h-80 md:h-[380px] flex items-center justify-center overflow-hidden"
          >
            <motion.div
              animate={{ 
                rotate: [0, 3, -3, 0], 
                scale: [1, 1.05, 1], 
                opacity: [0.8, 1, 0.8] 
              }}
              transition={{ duration: 8, repeat: Infinity, ease: [0.45, 0.05, 0.55, 0.95] }}
              className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(6,182,212,0.3),transparent_60%),radial-gradient(circle_at_70%_70%,rgba(99,102,241,0.3),transparent_65%)]"
            />
            <motion.div 
              initial={{ opacity: 0, y: 22, scale: 0.95 }} 
              animate={{ opacity: 1, y: 0, scale: 1 }} 
              transition={{ 
                delay: 0.4, 
                type: 'spring',
                stiffness: 100,
                damping: 20
              }} 
              className="relative w-full max-w-sm mx-auto text-center"
            >
              <h3 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Engagement Engine</h3>
              <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">Motion & realtime signals encourage focus without overload. Low latency keeps interactions fluid while layered gradients add depth.</p>
              <div className="mt-4 sm:mt-6 flex justify-center">
                <motion.div 
                  className="w-24 h-24 sm:w-32 sm:h-32 rounded-full bg-linear-to-br from-cyan-500 to-indigo-600 opacity-80 shadow-[0_0_40px_-4px_rgba(6,182,212,0.6)]"
                  animate={{
                    scale: [1, 1.1, 1],
                    opacity: [0.7, 0.9, 0.7],
                    boxShadow: [
                      '0_0_40px_-4px_rgba(6,182,212,0.6)',
                      '0_0_60px_-4px_rgba(6,182,212,0.8)',
                      '0_0_40px_-4px_rgba(6,182,212,0.6)'
                    ]
                  }}
                  transition={{ duration: 3, repeat: Infinity, ease: [0.45, 0.05, 0.55, 0.95] }}
                />
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* FAQ */}
      <section className="relative py-10 sm:py-14 md:py-24 px-4 sm:px-6 md:px-12 max-w-5xl mx-auto w-full">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="inline-block px-4 py-1.5 rounded-full bg-linear-to-r from-cyan-500/10 to-indigo-500/10 border border-cyan-500/20 backdrop-blur-sm mb-4"
          >
            <span className="text-xs sm:text-sm text-cyan-300 font-medium">Questions & Answers</span>
          </motion.div>
          
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
            className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4 bg-linear-to-r from-cyan-400 to-indigo-400 bg-clip-text text-transparent"
          >
            Frequently Asked Questions
          </motion.h2>
          
          <p className="text-sm sm:text-base text-gray-400 max-w-2xl mx-auto">
            Everything you need to know about our platform
          </p>
        </motion.div>
        <div className="space-y-4">
          {faqs.map((f, i) => {
            const open = openFaq === i;
            return (
              <motion.div
                key={f.q}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ 
                  delay: 0.1 + i * 0.05,
                  type: 'spring',
                  stiffness: 100,
                  damping: 20
                }}
                className="border border-gray-800 rounded-xl overflow-hidden bg-gray-900/60 backdrop-blur-xl hover:border-gray-700 transition-colors duration-300"
              >
                <motion.button
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="w-full flex items-center justify-between px-4 sm:px-5 py-3 sm:py-4 text-left group"
                  whileHover={{ backgroundColor: 'rgba(255,255,255,0.02)' }}
                  transition={{ duration: 0.2 }}
                >
                  <span className="font-medium text-sm md:text-base text-white tracking-tight group-hover:text-cyan-400 transition-colors duration-300 pr-2">{f.q}</span>
                  <motion.span 
                    className="text-cyan-400 text-lg"
                    animate={{ rotate: open ? 180 : 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                  >
                    {open ? '−' : '+'}
                  </motion.span>
                </motion.button>
                <motion.div
                  initial={false}
                  animate={{ 
                    height: open ? 'auto' : 0, 
                    opacity: open ? 1 : 0 
                  }}
                  transition={{ 
                    duration: 0.4,
                    ease: [0.25, 0.1, 0.25, 1]
                  }}
                  className="px-4 sm:px-5 overflow-hidden"
                >
                  {open && (
                    <motion.p 
                      initial={{ y: -10, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ duration: 0.3, delay: 0.1 }}
                      className="pb-4 sm:pb-5 text-xs sm:text-sm text-gray-400 leading-relaxed"
                    >
                      {f.a}
                    </motion.p>
                  )}
                </motion.div>
              </motion.div>
            );
          })}
        </div>
      </section>
      
      {/* Footer */}
      <footer className="mt-auto py-8 sm:py-10 border-t border-gray-800/70 bg-gray-950/90 backdrop-blur relative overflow-hidden">
        <motion.div 
          className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_20%_80%,rgba(6,182,212,0.25),transparent_60%)]"
          animate={{ 
            opacity: [0.15, 0.25, 0.15],
            scale: [1, 1.1, 1]
          }}
          transition={{ duration: 8, repeat: Infinity, ease: [0.45, 0.05, 0.55, 0.95] }}
        />
        
        {/* Subtle grid pattern */}
        <div className="absolute inset-0 opacity-[0.02]" style={{ 
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
          backgroundSize: '30px 30px'
        }} />
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 flex flex-col lg:flex-row items-center gap-4 sm:gap-6 justify-between text-xs text-gray-400 relative z-10">
          <motion.div 
            className="text-center lg:text-left"
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="text-sm font-semibold text-white">Uni Space Platform</div>
            <div className="mt-2">&copy; {new Date().getFullYear()} All rights reserved.</div>
          </motion.div>
          <motion.div 
            className="flex flex-wrap justify-center gap-4 sm:gap-6"
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
          >
            {['Privacy', 'Terms', 'Status', 'Docs', 'Support'].map((link, i) => (
              <motion.a 
                key={link}
                href="/" 
                className="hover:text-cyan-400 transition-colors duration-300"
                whileHover={{ y: -2 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              >
                {link}
              </motion.a>
            ))}
          </motion.div>
          <motion.div 
            className="flex gap-4 text-gray-500"
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            {['twitter', 'github', 'discord'].map(s => (
              <motion.a
                key={s}
                href="/"
                className="w-9 h-9 rounded-full flex items-center justify-center bg-gray-800 hover:bg-gray-700 text-xs uppercase tracking-wide hover:text-cyan-400 transition-colors duration-300"
                whileHover={{ 
                  scale: 1.1, 
                  y: -2,
                  boxShadow: '0 4px 12px -2px rgba(6,182,212,0.3)'
                }}
                whileTap={{ scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              >
                {s[0].toUpperCase()}
              </motion.a>
            ))}
          </motion.div>
        </div>
      </footer>
    </div>
  );
};

export default Home;