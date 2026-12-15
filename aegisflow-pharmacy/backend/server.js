import 'dotenv/config';
import http from 'node:http';
import app from './app.js';
import pool from './config/db.js';
import { attachScanSocket } from './websocket/scanSocket.js';

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    await pool.query('SELECT 1');
    console.log('Database connected');

    const server = http.createServer(app);
    attachScanSocket(server);

    server.listen(PORT, () => console.log(`Aegisflow API running on port ${PORT}`));
  } catch (error) {
    console.error('Could not connect to the database:', error.message);
    process.exit(1);
  }
};

start();