import { randomBytes } from 'node:crypto';

const PAIR_WINDOW_MS = 10 * 60 * 1000;

const sessions = new Map();

export const createSession = (userId, pcSocket) => {
  const code = randomBytes(16).toString('hex');

  sessions.set(code, {
    code,
    userId,
    pcSocket,
    phoneSocket: null,
    pairedOnce: false,
    createdAt: Date.now(),
  });

  return code;
};

export const findSession = (code) => {
  const session = sessions.get(code);
  if (!session) {
    return null;
  }

  const expired = !session.pairedOnce && Date.now() - session.createdAt > PAIR_WINDOW_MS;
  if (expired) {
    sessions.delete(code);
    return null;
  }

  return session;
};

export const attachPhone = (code, phoneSocket) => {
  const session = findSession(code);
  if (!session) {
    return null;
  }

  if (session.phoneSocket && session.phoneSocket !== phoneSocket) {
    session.phoneSocket.close(4000, 'Another phone connected.');
  }

  session.phoneSocket = phoneSocket;
  session.pairedOnce = true;
  return session;
};

export const removeSession = (code) => {
  const session = sessions.get(code);
  if (session?.phoneSocket) {
    session.phoneSocket.close(4001, 'The PC disconnected.');
  }
  sessions.delete(code);
};