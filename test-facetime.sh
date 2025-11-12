#!/bin/bash

# FaceTime Quick Test Script
# This script helps you quickly test the video call on different devices

echo "🎥 FaceTime Video Call - Quick Test Setup"
echo "=========================================="
echo ""

# Get IP address
if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    IP=$(ifconfig | grep "inet " | grep -v 127.0.0.1 | awk '{print $2}' | head -n 1)
else
    # Linux
    IP=$(hostname -I | awk '{print $1}')
fi

echo "📍 Your IP Address: $IP"
echo ""
echo "🖥️  Test on this computer:"
echo "   http://localhost:5173/facetime"
echo ""
echo "📱 Test on your phone (same WiFi):"
echo "   http://$IP:5173/facetime"
echo ""
echo "🌐 Starting development server with network access..."
echo ""

# Start the dev server
cd frontend && npm run dev -- --host

# The server will show its own URLs
# Keep this terminal open
