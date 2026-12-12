import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { GameRoomManager } from './server/gameRoom.ts';
import { SERVER_TICK_RATE } from './src/shared/constants.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function bootstrap(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
    },
    pingInterval: 10000,
    pingTimeout: 20000,
  });

  const roomManager = new GameRoomManager(io);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: roomManager.getRoomCount() });
  });

  io.on('connection', (socket) => {
    roomManager.attachSocketHandlers(socket);
  });

  const tickInterval = setInterval(() => {
    roomManager.tickAllRooms();
  }, Math.round(1000 / SERVER_TICK_RATE));

  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(distPath);
  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[VECTOR ZERO] received ${signal}, shutting down gracefully...`);
    clearInterval(tickInterval);

    const forceTimer = setTimeout(() => {
      console.warn('[VECTOR ZERO] forced shutdown after timeout');
      process.exit(0);
    }, 5000);
    forceTimer.unref();

    io.close(() => {
      httpServer.close(() => {
        clearTimeout(forceTimer);
        console.log('[VECTOR ZERO] server closed cleanly');
        process.exit(0);
      });
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[VECTOR ZERO] server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
