import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

interface ClientMeta {
  ws: WebSocket;
  roomId: string;
  playerId: string;
  displayName: string;
}

export async function createSudanServer(port = Number(process.env.PORT) || 3000) {
  const app = express();
  app.use(express.json());

  const rooms = new Map<string, Map<WebSocket, ClientMeta>>();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'sudan-life-rp-server', activeRooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.entries()).map(([roomId, members]) => ({
      roomId,
      playersCount: members.size,
      players: Array.from(members.values()).map((m) => ({
        playerId: m.playerId,
        displayName: m.displayName,
      })),
    }));
    res.json({ rooms: list });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const leaveRoom = (ws: WebSocket) => {
    for (const [roomId, members] of rooms.entries()) {
      const meta = members.get(ws);
      if (meta) {
        members.delete(ws);
        for (const peer of members.values()) {
          if (peer.ws.readyState === WebSocket.OPEN) {
            peer.ws.send(JSON.stringify({ type: 'leave', playerId: meta.playerId }));
          }
        }
        if (members.size === 0) {
          rooms.delete(roomId);
        }
      }
    }
  };

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', (raw: unknown) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          roomId?: string;
          playerId?: string;
          displayName?: string;
          packet?: unknown;
          chat?: unknown;
        };

        if (msg.type === 'join' && msg.roomId && msg.playerId) {
          leaveRoom(ws);
          const roomId = String(msg.roomId).trim() || 'khartoum_main';
          let members = rooms.get(roomId);
          if (!members) {
            members = new Map();
            rooms.set(roomId, members);
          }
          members.set(ws, {
            ws,
            roomId,
            playerId: String(msg.playerId),
            displayName: String(msg.displayName || 'مواطن'),
          });
          ws.send(
            JSON.stringify({
              type: 'joined',
              roomId,
              playersCount: members.size,
            })
          );
          return;
        }

        if ((msg.type === 'state' || msg.type === 'chat') && msg.roomId) {
          const members = rooms.get(String(msg.roomId));
          if (!members) return;
          const out = JSON.stringify(msg);
          for (const peer of members.values()) {
            if (peer.ws !== ws && peer.ws.readyState === WebSocket.OPEN) {
              peer.ws.send(out);
            }
          }
        }
      } catch {
        // ignore invalid json message
      }
    });

    ws.on('close', () => leaveRoom(ws));
    ws.on('error', () => leaveRoom(ws));
  });

  await new Promise<void>((resolve) => {
    server.listen(port, '0.0.0.0', () => resolve());
  });

  return { app, server, wss, rooms };
}

// Start directly when executed as main entry
const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  process.argv[1].endsWith('server.ts');

if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  createSudanServer(port).catch((err) => {
    console.error('Failed to start Sudan Life RP server:', err);
    process.exit(1);
  });
}
