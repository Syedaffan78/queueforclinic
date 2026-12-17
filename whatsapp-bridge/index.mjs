import crypto from 'node:crypto';
import http from 'node:http';
import * as baileys from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import qrcodeTerminal from 'qrcode-terminal';

const makeWASocket =
  baileys.default?.default || baileys.default || baileys.makeWASocket;
const { DisconnectReason, fetchLatestBaileysVersion, useMultiFileAuthState } = baileys;

const PORT = Number(process.env.PORT || process.env.WA_BRIDGE_PORT || 4001);
const SECRET = (process.env.WHATSAPP_WEBHOOK_SECRET || '').trim();
const AUTH_DIR = process.env.WA_AUTH_DIR || '.whatsapp-auth';
const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB

if (!SECRET && process.env.NODE_ENV === 'production') {
  console.error('[WA] Fatal: WHATSAPP_WEBHOOK_SECRET is required in production.');
  process.exit(1);
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAuthorized(req, urlObj) {
  if (!SECRET) return process.env.NODE_ENV !== 'production';
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ') && timingSafeEqualStr(authHeader.slice(7), SECRET)) {
    return true;
  }
  const queryToken = urlObj?.searchParams?.get('token');
  if (queryToken && timingSafeEqualStr(queryToken, SECRET)) {
    return true;
  }
  return false;
}

let sock = null;
let ready = false;
let latestQr = '';
let lastError = '';
let step = 'initializing';

async function startWhatsApp() {
  step = 'loading_auth';
  console.log('[WA] Loading auth state from', AUTH_DIR);
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

  step = 'fetching_version';
  console.log('[WA] Fetching latest WhatsApp Web version...');
  const { version } = await fetchLatestBaileysVersion().catch((e) => {
    console.warn('[WA] Version fetch fallback:', e?.message);
    return { version: [2, 3000, 1015901307] };
  });
  console.log('[WA] Using WA version:', version);

  step = 'connecting_socket';
  sock = makeWASocket({
    version,
    auth: state,
    browser: ['QueueFlow OPD', 'Chrome', '1.0.0'],
    printQRInTerminal: false,
    connectTimeoutMs: 30000,
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      latestQr = qr;
      lastError = '';
      step = 'qr_ready';
      console.log('\n[WA] QR ready! Scan at http://localhost:' + PORT + '/qr or below:\n');
      qrcodeTerminal.generate(qr, { small: true });
    }
    if (connection === 'open') {
      ready = true;
      latestQr = '';
      lastError = '';
      step = 'connected';
      console.log('[WA] Connected and ready on port', PORT);
    } else if (connection === 'close') {
      ready = false;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      lastError = lastDisconnect?.error?.message || `Disconnected (${statusCode ?? 'unknown'})`;
      step = 'closed';
      console.error('[WA] Connection closed:', lastError);
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) {
        setTimeout(() => startWhatsApp().catch((e) => {
          lastError = String(e);
          console.error('[WA] Reconnect error:', e);
        }), 2500);
      }
    }
  });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  if (req.method === 'GET' && (pathname === '/' || pathname === '/health')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, ready, step, hasQr: Boolean(latestQr) }));
    return;
  }

  if (req.method === 'GET' && pathname === '/qr') {
    if (!isAuthorized(req, urlObj)) {
      res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('Unauthorized. Provide Authorization: Bearer <WHATSAPP_WEBHOOK_SECRET> or ?token=<secret>.');
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    if (ready) {
      res.end('<html><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>WhatsApp Connected</h2><p>Your WhatsApp bridge is active and ready.</p></body></html>');
      return;
    }
    if (!latestQr) {
      res.end(`<html><head><meta http-equiv="refresh" content="3"></head><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>Waiting for QR code...</h2><p>Step: <code>${escapeHtml(step)}</code></p><p>${lastError ? `Error: ${escapeHtml(lastError)}` : 'Connecting to WhatsApp Web...'}</p><p>Refreshing automatically every 3s.</p></body></html>`);
      return;
    }
    const dataUrl = await QRCode.toDataURL(latestQr, { width: 320, margin: 2 });
    res.end(`<html><head><meta http-equiv="refresh" content="15"></head><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>Scan with WhatsApp → Linked Devices</h2><img src="${dataUrl}" alt="WhatsApp QR" style="border:1px solid #ddd;border-radius:12px"/><p>Refreshes every 15s until connected.</p></body></html>`);
    return;
  }

  if (req.method !== 'POST' || pathname !== '/send') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  if (!isAuthorized(req, urlObj)) {
    res.writeHead(401);
    res.end('Unauthorized');
    return;
  }

  const chunks = [];
  let totalBytes = 0;
  try {
    for await (const c of req) {
      totalBytes += c.length;
      if (totalBytes > MAX_BODY_BYTES) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Payload too large (max 5MB)' }));
        return;
      }
      chunks.push(c);
    }
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Failed to read request body' }));
    return;
  }

  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
    return;
  }

  if (!sock || !ready) {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'WhatsApp bridge not connected yet' }));
    return;
  }

  const digits = String(body.to || '').replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid recipient phone number' }));
    return;
  }
  const jid = `${digits}@s.whatsapp.net`;

  try {
    if (body.message) {
      await sock.sendMessage(jid, { text: String(body.message) });
    }

    if (body.invoicePdfBase64) {
      await sock.sendMessage(jid, {
        document: Buffer.from(String(body.invoicePdfBase64), 'base64'),
        mimetype: body.invoiceMimeType || 'application/pdf',
        fileName: body.invoiceFilename || 'invoice.pdf',
      });
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  } catch (err) {
    console.error('[WA] Send failed:', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Failed to dispatch WhatsApp message' }));
  }
});

server.listen(PORT, () => {
  console.log(`WhatsApp bridge listening on port ${PORT}`);
  startWhatsApp().catch((err) => {
    lastError = String(err);
    console.error('[WA] Fatal start error:', err);
  });
});
