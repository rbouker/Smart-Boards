// Removes the Smart Boards Windows Service (e.g. before reinstalling, or to
// move the app to a different machine). Must be run from an elevated
// (Administrator) terminal.

const path = require('path');
const { Service } = require('node-windows');

const svc = new Service({
  name: 'SmartBoards',
  script: path.join(__dirname, '..', 'server', 'index.js'),
});

svc.on('uninstall', () => {
  console.log('Service "SmartBoards" uninstalled.');
});

svc.uninstall();
