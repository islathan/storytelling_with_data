// Vite plugin: relays messages between the big screen and phone controllers over the
// dev server's own WebSocket (PLAN.md §6). No extra server process; dev mode only.
//
// Client -> server events (sent with import.meta.hot.send):
//   swd:hello { role: 'screen' }                 -> swd:room { room }
//   swd:hello { role: 'phone', room, id }        -> swd:joined { room } | swd:error { code }
//   swd:msg   { room, to: 'screen'|'phones', from, type, payload }  forwarded as swd:msg
//   swd:ping  { room, id, role }                 keeps a phone alive (timeout 6 s)
// Server -> screen: swd:peer { id, up } when a phone joins or times out.
import os from 'node:os';

const PHONE_TIMEOUT_MS = 6000;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I/O, easy to read aloud

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/^(docker|br-|veth|virbr|lo)/.test(name)) continue; // container bridges are unreachable from a phone
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

export function swdRelay() {
  return {
    name: 'swd-relay',
    apply: 'serve',
    configureServer(server) {
      const rooms = new Map(); // code -> { screen, phones: Map<id, { client, last }> }

      const newCode = () => {
        let code;
        do code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
        while (rooms.has(code));
        return code;
      };

      server.middlewares.use('/__swd/info', (req, res) => {
        const port = server.httpServer?.address()?.port ?? server.config.server.port;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ urls: lanAddresses().map((ip) => `http://${ip}:${port}/phone.html`) }));
      });

      server.ws.on('swd:hello', (data, client) => {
        if (data?.role === 'screen') {
          const room = newCode();
          rooms.set(room, { screen: client, phones: new Map() });
          client.send('swd:room', { room });
          server.config.logger.info(`[swd] screen opened room ${room}`, { timestamp: true });
          return;
        }
        const r = rooms.get(String(data?.room ?? '').toUpperCase());
        if (!r) return client.send('swd:error', { code: 'no-room' });
        const isNew = !r.phones.has(data.id);
        r.phones.set(data.id, { client, last: Date.now() });
        client.send('swd:joined', { room: data.room.toUpperCase() });
        if (isNew) r.screen.send('swd:peer', { id: data.id, up: true });
      });

      server.ws.on('swd:msg', (data, client) => {
        const r = rooms.get(data?.room);
        if (!r) return client.send('swd:error', { code: 'no-room' });
        const msg = { from: data.from, type: data.type, payload: data.payload };
        if (data.to === 'screen') r.screen.send('swd:msg', msg);
        else if (data.to === 'phones') for (const p of r.phones.values()) p.client.send('swd:msg', msg);
        else r.phones.get(data.to)?.client.send('swd:msg', msg);
      });

      server.ws.on('swd:ping', (data) => {
        const p = rooms.get(data?.room)?.phones.get(data?.id);
        if (p) p.last = Date.now();
      });

      const timer = setInterval(() => {
        const now = Date.now();
        for (const r of rooms.values()) {
          for (const [id, p] of r.phones) {
            if (now - p.last < PHONE_TIMEOUT_MS) continue;
            r.phones.delete(id);
            r.screen.send('swd:peer', { id, up: false });
          }
        }
      }, 1000);
      server.httpServer?.on('close', () => clearInterval(timer));
    },
  };
}
