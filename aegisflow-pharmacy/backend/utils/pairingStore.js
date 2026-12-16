import { randomBytes } from 'node:crypto';

const PAIR_WINDOW_MS = 10 * 60 * 1000;
const SESSION_MAX_AGE_MS = 30 * 60 * 1000;
const MAX_QUEUED_SCANS = 25;

const sessions = new Map();

export const createSession = (userId, pcSocket = null) => {
  const code = randomBytes(16).toString('hex');

  sessions.set(code, {
    code,
    userId,
    pcSocket,
    phoneSocket: null,
    phoneConnected: false,
    scanQueue: [],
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

  const age = Date.now() - session.createdAt;
  const expired = age > SESSION_MAX_AGE_MS || (!session.pairedOnce && age > PAIR_WINDOW_MS);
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
  session.phoneConnected = true;
  session.pairedOnce = true;
  return session;
};

export const findOwnedSession = (code, userId) => {
  const session = findSession(code);
  return session && String(session.userId) === String(userId) ? session : null;
};

export const connectPhoneHttp = (code) => {
  const session = findSession(code);
  if (!session) return null;
  session.phoneConnected = true;
  session.pairedOnce = true;
  return session;
};

export const disconnectPhoneHttp = (code) => {
  const session = findSession(code);
  if (!session) return false;
  session.phoneConnected = false;
  return true;
};

export const queueScannerCode = (code, barcode) => {
  const session = connectPhoneHttp(code);
  if (!session) return null;
  if (session.scanQueue.length >= MAX_QUEUED_SCANS) session.scanQueue.shift();
  session.scanQueue.push({ barcode, receivedAt: Date.now() });
  return session;
};

export const takeScannerCodes = (session) => session.scanQueue.splice(0, session.scanQueue.length);

export const removeSession = (code) => {
  const session = sessions.get(code);
  if (session?.phoneSocket) {
    session.phoneSocket.close(4001, 'The PC disconnected.');
  }
  if (session) session.phoneConnected = false;
  sessions.delete(code);
};
