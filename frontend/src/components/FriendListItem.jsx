import React from "react";
import { motion } from "framer-motion";

/**
 * FriendListItem
 * Compact friend row for the chat sidebar with:
 * - Avatar + online dot
 * - Name
 * - Last message preview or typing state
 * - Time and optional unread badge
 */
export default function FriendListItem({
  name,
  online = null,
  lastMessage,
  lastTime,
  isTyping = false,
  unreadCount = 0,
  selected = false,
  onClick,
  AvatarComponent,
}) {
  return (
    <motion.button
      whileHover={{ scale: 1.02, backgroundColor: selected ? undefined : "rgba(255,255,255,0.04)" }}
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      className={`group w-full text-left flex items-center gap-3 p-3.5 rounded-xl border overflow-hidden relative
        ${selected
          ? "border-cyan-500/40 bg-linear-to-r from-cyan-600/15 to-purple-600/10 shadow-inner"
          : "border-white/5 hover:bg-white/5 active:bg-white/10"}
      `}
      layout
    >
      {!selected && <div className="absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity bg-linear-to-r from-cyan-500/20 via-transparent to-purple-600/20 pointer-events-none" />}
      <div className="relative shrink-0">
        {AvatarComponent}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="font-semibold text-base truncate">{name}</div>
          <div className="text-[11px] leading-none text-gray-500 tabular-nums shrink-0">
            {lastTime || ""}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-sm text-gray-400 truncate flex-1">
            {isTyping ? (
              <span className="flex items-center gap-1 text-cyan-400 italic">
                <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce" />
                <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: "120ms" }} />
                <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: "240ms" }} />
                <span className="ml-1">typing…</span>
              </span>
            ) : (
              lastMessage || "Tap to chat"
            )}
          </div>

          {unreadCount > 0 && (
            <span className="inline-flex items-center justify-center px-2 min-w-5 h-5 text-[11px] rounded-full bg-cyan-500 text-white font-semibold shrink-0">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
          
          {online && !unreadCount && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          )}
        </div>
      </div>
    </motion.button>
  );
}
