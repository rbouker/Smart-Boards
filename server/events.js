// Server-Sent Events: tells every open display board right away that the guest
// list changed (approve, create, edit, delete, auto-removal), so it can reload
// the list itself without waiting for the next poll.

const clients = new Set();
const HEARTBEAT_MS = 25 * 1000;

function subscribe(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n'); // browser reconnects after 3s if the connection drops
  clients.add(res);
  req.on('close', () => clients.delete(res));
}

function broadcastGuestsChanged() {
  for (const res of clients) {
    res.write('event: guests\ndata: changed\n\n');
  }
}

// A comment line every 25s keeps proxies/the OS from closing an idle connection.
setInterval(() => {
  for (const res of clients) {
    res.write(': ping\n\n');
  }
}, HEARTBEAT_MS).unref();

module.exports = { subscribe, broadcastGuestsChanged };
