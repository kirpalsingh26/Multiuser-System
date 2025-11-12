import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import Home from './pages/Home'
import Chat from './pages/Chat'
import FaceTime from './pages/FaceTime'
import Drawing from './pages/Drawing'
import TickTacToeGame from './pages/TickTacToeGame'
import Coding from './pages/Coding'
import Profile from './pages/Profile'
import Login from './pages/Login'
import Register from './pages/Register'

function App() {
  return (
    <Router>
      <div className="min-h-screen relative bg-linear-to-br from-gray-900 via-black to-gray-800">
        {/* Radial gradient overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,var(--tw-gradient-stops))] from-rose-500/20 via-transparent to-transparent pointer-events-none" />
        
        {/* Content */}
        <div className="relative min-h-screen">
          <Navbar />
          <main className="min-h-[calc(100vh-5rem)]">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/chat" element={
                <ProtectedRoute>
                  <Chat />
                </ProtectedRoute>
              } />
              <Route path="/chat/:friendId" element={
                <ProtectedRoute>
                  <Chat />
                </ProtectedRoute>
              } />
              <Route path="/facetime" element={
                <ProtectedRoute>
                  <FaceTime />
                </ProtectedRoute>
              } />
              <Route path="/facetime/:roomId" element={
                <ProtectedRoute>
                  <FaceTime />
                </ProtectedRoute>
              } />
              <Route path="/drawing" element={
                <ProtectedRoute>
                  <Drawing />
                </ProtectedRoute>
              } />
              <Route path="/ticktactoegame" element={
                <ProtectedRoute>
                  <TickTacToeGame />
                </ProtectedRoute>
              } />
              <Route path="/coding" element={<Coding />} />
              <Route path="/profile" element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              } />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Routes>
          </main>
        </div>
      </div>
    </Router>
  )
}

export default App
