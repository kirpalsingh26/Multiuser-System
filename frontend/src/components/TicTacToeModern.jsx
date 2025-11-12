import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  RiBrushLine,
  RiEraserLine,
  RiPaletteLine,
  RiArrowGoBackLine,
  RiArrowGoForwardLine,
  RiDeleteBin6Line,
  RiDownload2Line,
} from "react-icons/ri";

// Converted: This component now renders a modern Drawing Canvas with basic tools.
export default function TicTacToeModern() {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [tool, setTool] = useState("brush"); // 'brush' | 'eraser'
  const [color, setColor] = useState("#22d3ee"); // cyan-400 default
  const [lineWidth, setLineWidth] = useState(6);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [history, setHistory] = useState([]); // ImageData[]
  const [redoStack, setRedoStack] = useState([]);

  const colors = [
    "#ffffff",
    "#22d3ee",
    "#60a5fa",
    "#a78bfa",
    "#f472b6",
    "#f87171",
    "#f59e0b",
    "#34d399",
  ];

  // Resize canvas to container while preserving content
  useEffect(() => {
    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      const wrapper = containerRef.current;
      if (!canvas || !wrapper) return;
      const ctx = canvas.getContext("2d");
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { width } = wrapper.getBoundingClientRect();
      const height = Math.max(400, (width * 9) / 16);
      canvas.width = Math.floor(width);
      canvas.height = Math.floor(height);
      ctx.putImageData(img, 0, 0);
    };
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, []);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    return { x, y };
  };

  const pushHistory = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((h) => [...h, snapshot]);
    setRedoStack([]);
  };

  const startDrawing = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    pushHistory();
    setIsDrawing(true);
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const { x, y } = getPos(e);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = lineWidth;
    if (tool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = color;
    }
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.closePath();
    setIsDrawing(false);
  };

  const undo = () => {
    if (history.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setRedoStack((r) => [...r, current]);
    ctx.putImageData(prev, 0, 0);
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h, ctx.getImageData(0, 0, canvas.width, canvas.height)]);
    ctx.putImageData(next, 0, 0);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    pushHistory();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const downloadImage = () => {
    const canvas = canvasRef.current;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "drawing.png";
    a.click();
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-gray-950 via-gray-900 to-gray-800 text-white px-4 py-8">
      <motion.h1
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="text-3xl sm:text-4xl font-extrabold mb-6 text-center bg-linear-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent"
      >
        🖌️ Drawing Canvas
      </motion.h1>

      {/* Toolbar */}
      <div className="max-w-6xl mx-auto mb-5">
        <div className="bg-gray-900/60 backdrop-blur-xl rounded-xl border border-gray-700/30 shadow-2xl p-4 flex flex-wrap items-center gap-2 justify-center">
          {/* tools */}
          {[{ icon: <RiBrushLine />, name: "brush" }, { icon: <RiEraserLine />, name: "eraser" }].map(({ icon, name }) => (
            <motion.button
              key={name}
              whileTap={{ scale: 0.95 }}
              onClick={() => setTool(name)}
              className={`p-3 rounded-lg text-xl transition ${tool === name ? "bg-cyan-600 text-white shadow-lg" : "bg-gray-700 text-gray-300 hover:bg-gray-600"}`}
              title={name}
            >
              {icon}
            </motion.button>
          ))}

          {/* color picker */}
          <div className="relative">
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowColorPicker((s) => !s)}
              className="p-3 rounded-lg bg-gray-700 hover:bg-gray-600 flex items-center gap-2"
              title="Color"
            >
              <RiPaletteLine className="text-cyan-400" />
              <span className="w-5 h-5 rounded-full border-2 border-white" style={{ backgroundColor: color }} />
            </motion.button>
            <AnimatePresence>
              {showColorPicker && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="absolute top-14 left-1/2 -translate-x-1/2 bg-gray-900 border border-gray-700 rounded-xl shadow-xl p-4 flex flex-wrap gap-3 z-50 w-60 justify-center"
                >
                  {colors.map((c) => (
                    <motion.button
                      key={c}
                      onClick={() => { setColor(c); setShowColorPicker(false); }}
                      whileHover={{ scale: 1.08 }}
                      className={`w-8 h-8 rounded-full border-2 ${c === color ? "border-cyan-400 shadow-cyan-400/50 shadow-md" : "border-gray-700"}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full mt-1 rounded-lg cursor-pointer bg-transparent" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* line width */}
          <input
            type="range"
            min="1"
            max="40"
            value={lineWidth}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            className="w-24 accent-cyan-500"
          />

          {/* actions */}
          <button onClick={undo} className="p-3 bg-gray-700 hover:bg-gray-600 rounded-lg" title="Undo"><RiArrowGoBackLine /></button>
          <button onClick={redo} className="p-3 bg-gray-700 hover:bg-gray-600 rounded-lg" title="Redo"><RiArrowGoForwardLine /></button>
          <button onClick={clearCanvas} className="p-3 bg-gray-700 hover:bg-red-600 rounded-lg" title="Clear"><RiDeleteBin6Line /></button>
          <button onClick={downloadImage} className="p-3 bg-gray-700 hover:bg-green-600 rounded-lg" title="Download"><RiDownload2Line /></button>
        </div>
      </div>

      {/* Canvas */}
      <div ref={containerRef} className="max-w-6xl mx-auto border border-gray-700 rounded-2xl shadow-xl overflow-hidden bg-black/60 backdrop-blur-sm">
        <canvas
          ref={canvasRef}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
          className="cursor-crosshair w-full h-[60vh] sm:h-[65vh]"
        />
      </div>

      <p className="text-gray-500 mt-5 text-center text-sm">Modern Drawing Canvas • React + Tailwind + Framer Motion</p>
    </div>
  );
}
