// Installs the Smart Boards server as a real Windows Service, so it starts
// automatically at boot - no user login required, unlike the previous
// pm2-windows-startup approach. Must be run from an elevated (Administrator)
// terminal. See README "Deployment in the Building".

const path = require('path');
const { Service } = require('node-windows');

const svc = new Service({
  name: 'SmartBoards',
  description: 'Smart Boards guest gallery server (Hausdorff Center for Mathematics, Uni Bonn)',
  script: path.join(__dirname, '..', 'server', 'index.js'),
  nodeOptions: ['--no-warnings'],
});

svc.on('install', () => {
  console.log('Service "SmartBoards" installed. Starting it now...');
  svc.start();
});

svc.on('alreadyinstalled', () => {
  console.log('Service "SmartBoards" is already installed.');
});

svc.on('start', () => {
  console.log('Service "SmartBoards" started. It will now also start automatically on every boot.');
});

svc.on('error', (err) => {
  console.error('Service install error:', err);
});

svc.install();
