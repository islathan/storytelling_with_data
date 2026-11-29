// Messaging between big screen and phone via the Vite dev server's WebSocket
// (PLAN.md §6, relay in scripts/vite-relay.mjs). In a production build there is no
// import.meta.hot, so connect() returns a stub with `available: false`.

/**
 * @param {{ role: 'screen'|'phone', room?: string, id?: string }} opts
 * @returns {{ available: boolean, room: string|null, id: string, send(type, payload, to?): void,
 *   on(type, cb): void, onStatus(cb): void, onPeer(cb): void, onRoom(cb): void, onError(cb): void }}
 */
export function connect({ role, room = null, id = role }) {
  const handlers = new Map();
  const statusCbs = [], peerCbs = [], roomCbs = [], errorCbs = [];
  const link = {
    available: false,
    room,
    id,
    send() {},
    on(type, cb) { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(cb); },
    onStatus(cb) { statusCbs.push(cb); },
    onPeer(cb) { peerCbs.push(cb); },
    onRoom(cb) { roomCbs.push(cb); },
    onError(cb) { errorCbs.push(cb); },
  };

  if (import.meta.hot) {
    const hot = import.meta.hot;
    link.available = true;
    const hello = () => hot.send('swd:hello', { role, room: link.room, id });
    link.send = (type, payload = {}, to = role === 'screen' ? 'phones' : 'screen') =>
      hot.send('swd:msg', { room: link.room, to, from: id, type, payload });

    hot.on('swd:msg', ({ from, type, payload }) => (handlers.get(type) ?? []).forEach((cb) => cb(payload, from)));
    hot.on('swd:room', ({ room: r }) => { link.room = r; roomCbs.forEach((cb) => cb(r)); });
    hot.on('swd:joined', ({ room: r }) => { link.room = r; statusCbs.forEach((cb) => cb('joined')); });
    hot.on('swd:peer', (p) => peerCbs.forEach((cb) => cb(p)));
    hot.on('swd:error', (e) => errorCbs.forEach((cb) => cb(e)));
    hot.on('vite:ws:disconnect', () => statusCbs.forEach((cb) => cb('offline')));
    hot.on('vite:ws:connect', () => { statusCbs.forEach((cb) => cb('online')); if (role === 'phone' && link.room) hello(); });

    link.hello = (r = link.room) => { link.room = r; hello(); };
    if (role === 'screen' || link.room) hello(); // buffered by Vite until the socket is open
    if (role === 'phone') setInterval(() => link.room && hot.send('swd:ping', { room: link.room, id, role }), 2000);
  }
  return link;
}
