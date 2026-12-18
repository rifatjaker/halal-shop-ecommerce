const http = require('http');
const https = require('https');
const fs = require('fs');
const { execFile } = require('child_process');
const path = require('path');

const PORT = Number(process.env.POS_PRINTER_AGENT_PORT || 18245);
const TOKEN = process.env.POS_PRINTER_AGENT_TOKEN || '';

const sendScript = path.join(__dirname, 'send-printer.ps1');
const certFile = process.env.POS_PRINTER_CERT || path.join(__dirname, 'cert.pem');
const keyFile = process.env.POS_PRINTER_KEY || path.join(__dirname, 'key.pem');

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
}

function json(res, status, body) {
  cors(res);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function authorized(req) {
  if (!TOKEN) return true;
  return req.headers.authorization === `Bearer ${TOKEN}`;
}

function runPowershell(args) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args], { windowsHide: true, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(new Error(stderr || error.message));
      else resolve(stdout.trim());
    });
  });
}

async function printers() {
  const output = await runPowershell(['-Command', "Get-CimInstance Win32_Printer | Select-Object Name,PortName,Default | ConvertTo-Json -Compress"]);
  if (!output) return [];
  const parsed = JSON.parse(output);
  return Array.isArray(parsed) ? parsed : [parsed];
}

async function sendRaw(printer, payload) {
  await runPowershell(['-File', sendScript, '-PrinterName', printer, '-PayloadBase64', payload]);
}

async function requestHandler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  if (!authorized(req)) return json(res, 401, { error: 'Unauthorized' });

  if (req.method === 'GET' && req.url === '/status') {
    return json(res, 200, { ok: true, agent: 'Nagoya POS Printer Agent', version: '1.0.0' });
  }
  if (req.method === 'GET' && req.url === '/printers') {
    try { return json(res, 200, { printers: await printers() }); }
    catch (error) { return json(res, 500, { error: error.message }); }
  }
  if (req.method === 'POST' && req.url === '/send') {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 2 * 1024 * 1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        if (!data.printer || !data.payload) return json(res, 400, { error: 'printer and payload are required' });
        await sendRaw(data.printer, data.payload);
        json(res, 200, { ok: true });
      } catch (error) { json(res, 500, { error: error.message }); }
    });
    return;
  }
  json(res, 404, { error: 'Not found' });
}

if (fs.existsSync(certFile) && fs.existsSync(keyFile)) {
  https.createServer({
    cert: fs.readFileSync(certFile),
    key: fs.readFileSync(keyFile),
  }, requestHandler).listen(PORT, '127.0.0.1', () => {
    console.log(`Nagoya POS Printer Agent listening on https://127.0.0.1:${PORT}`);
  });
} else {
  http.createServer(requestHandler).listen(PORT, '127.0.0.1', () => {
    console.log(`Nagoya POS Printer Agent listening on http://127.0.0.1:${PORT}`);
    console.log('HTTPS certificate not found. Run generate-cert.ps1 before using the hosted HTTPS POS site.');
  });
}
