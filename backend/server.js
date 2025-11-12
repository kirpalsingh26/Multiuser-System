require('dotenv').config();
const { spawn } = require('child_process');
const path = require('path');

const servers = [
  {
    name: 'Main API (Auth/Profile)',
    script: 'index.js',
    port: process.env.PORT || 3001,
    env: { ...process.env, PORT: process.env.PORT || 3001 }
  },
  {
    name: 'Friends API',
    script: 'friends-api.js',
    port: 3002,
    env: { ...process.env, PORT: 3002 }
  },
  {
    name: 'Socket.IO Server (TicTacToe/Drawing/Chat)',
    script: 'tictactoe-server.js',
    port: 4000,
    env: { ...process.env, PORT: 4000 }
  }
];

const processes = [];

function startServer(config) {
  console.log(`\n🚀 Starting ${config.name} on port ${config.port}...`);
  
  const proc = spawn('node', [path.join(__dirname, config.script)], {
    env: config.env,
    stdio: 'inherit'
  });

  proc.on('error', (err) => {
    console.error(`❌ ${config.name} failed to start:`, err);
  });

  proc.on('exit', (code, signal) => {
    if (code !== 0 && code !== null) {
      console.error(`❌ ${config.name} exited with code ${code}`);
    }
    if (signal) {
      console.log(`⚠️  ${config.name} was killed with signal ${signal}`);
    }
  });

  processes.push({ name: config.name, proc });
  return proc;
}

// Start all servers
console.log('════════════════════════════════════════════════════════');
console.log('   Starting All Backend Services');
console.log('════════════════════════════════════════════════════════');

servers.forEach(startServer);

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\n⚠️  Shutting down all servers...');
  processes.forEach(({ name, proc }) => {
    console.log(`   Stopping ${name}...`);
    proc.kill('SIGTERM');
  });
  setTimeout(() => {
    console.log('✅ All servers stopped.');
    process.exit(0);
  }, 2000);
});

process.on('SIGTERM', () => {
  console.log('\n\n⚠️  SIGTERM received, shutting down...');
  processes.forEach(({ name, proc }) => {
    proc.kill('SIGTERM');
  });
  setTimeout(() => process.exit(0), 2000);
});

console.log('\n✅ All servers starting...');
console.log('   Press Ctrl+C to stop all servers\n');
