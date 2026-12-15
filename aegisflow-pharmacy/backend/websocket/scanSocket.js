import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { cleanBarcode } from '../utils/barcodeValidation.js';
import { attachPhone, createSession, findSession, removeSession } from '../utils/pairingStore.js';

const HEARTBEAT_MS = 30 * 1000;

const verifyToken = (token) => {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    return payload.id ?? null;
  } catch {
    return null;
  }
};

const send = (socket, message) => {
  if (socket && socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(message));
  }
};

const handlePc = (socket, token) => {
  const userId = verifyToken(token);
  if (!userId) {
    socket.close(4003, 'Invalid token.');
    return;
  }

  const code = createSession(userId, socket);
  send(socket, { type: 'session', code });

  socket.on('close', () => removeSession(code));
};

const handlePhone = (socket, code) => {
  const session = attachPhone(code, socket);
  if (!session) {
    socket.close(4004, 'Pairing code is invalid or expired.');
    return;
  }

  send(socket, { type: 'paired' });
  send(session.pcSocket, { type: 'phone-connected' });

  socket.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (message.type !== 'scan') {
      return;
    }

    const barcode = cleanBarcode(message.barcode);
    if (barcode.length < 4 || barcode.length > 50) {
      send(socket, { type: 'rejected', reason: 'Barcode length is not valid.' });
      return;
    }

    const live = findSession(code);
    if (!live || live.phoneSocket !== socket) {
      return;
    }

    send(live.pcSocket, { type: 'scan', barcode });
    send(socket, { type: 'sent', barcode });
  });

  socket.on('close', () => {
    const live = findSession(code);
    if (live && live.phoneSocket === socket) {
      live.phoneSocket = null;
      send(live.pcSocket, { type: 'phone-disconnected' });
    }
  });
};

export const attachScanSocket = (httpServer) => {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url, 'http://localhost');

    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, url);
    });
  });

  wss.on('connection', (socket, url) => {
    socket.isAlive = true;
    socket.on('pong', () => {
      socket.isAlive = true;
    });
    socket.on('error', () => {});

    const role = url.searchParams.get('role');

    if (role === 'pc') {
      handlePc(socket, url.searchParams.get('token'));
    } else if (role === 'phone') {
      handlePhone(socket, url.searchParams.get('code'));
    } else {
      socket.close(4002, 'Unknown role.');
    }
  });

  const heartbeat = setInterval(() => {
    wss.clients.forEach((socket) => {
      if (!socket.isAlive) {
        socket.terminate();
        return;
      }
      socket.isAlive = false;
      socket.ping();
    });
  }, HEARTBEAT_MS);

  wss.on('close', () => clearInterval(heartbeat));
};