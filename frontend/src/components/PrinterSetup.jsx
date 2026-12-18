import { useEffect, useState } from 'react';
import { PRINTER_SETTINGS_KEY } from '../lib/printerBridge';

const SETTINGS_KEY = PRINTER_SETTINGS_KEY;
const defaultSettings = {
  agentUrl: 'https://127.0.0.1:18245',
  printer: '',
  paperWidth: '80',
  autoPrint: true,
  autoOpenDrawer: true,
};

export const getPrinterSettings = () => {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return defaultSettings;
  }
};

const bytesToBase64 = (bytes) => {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
};

const escPos = (text, feed = 3) => {
  const encoder = new TextEncoder();
  const textBytes = encoder.encode(text);
  const commands = [0x1b, 0x40, 0x1b, 0x61, 0x01, ...textBytes, 0x1b, 0x64, feed, 0x1d, 0x56, 0x41, 0x10];
  return bytesToBase64(Uint8Array.from(commands));
};

const drawerPayload = () => bytesToBase64(Uint8Array.from([0x1b, 0x70, 0x00, 0x19, 0xfa]));

export default function PrinterSetup({ open, onClose }) {
  const [settings, setSettings] = useState(getPrinterSettings);
  const [printers, setPrinters] = useState([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const request = async (path, options) => {
    const response = await fetch(`${settings.agentUrl}${path}`, options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Agent request failed (${response.status})`);
    return data;
  };

  const checkAgent = async () => {
    setBusy(true);
    setStatus('Connecting...');
    try {
      await request('/status');
      const data = await request('/printers');
      setPrinters(data.printers || []);
      setStatus('Agent connected');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (open) checkAgent();
  }, [open]);

  const save = () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    setStatus('Settings saved');
  };

  const send = async (payload) => {
    if (!settings.printer) throw new Error('Select a printer first');
    await request('/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ printer: settings.printer, payload }),
    });
  };

  const testPrint = async () => {
    setBusy(true);
    try {
      await send(escPos('\nNAGOYA CRAVINGS\n80mm printer test\n\nPrinter setup successful.\n'));
      setStatus('Test receipt sent');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };

  const testDrawer = async () => {
    setBusy(true);
    try {
      await send(drawerPayload());
      setStatus('Cash drawer pulse sent');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <div className="text-lg font-black text-slate-900">Printer & Cash Drawer</div>
            <div className="text-xs font-bold text-slate-500">MUNBYN ITPP072 · 80 mm · USB</div>
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-xl text-slate-400 hover:bg-slate-100">×</button>
        </div>

        <div className="space-y-4 p-5">
          <label className="block">
            <span className="text-xs font-black text-slate-600">Local printer agent URL</span>
            <input value={settings.agentUrl} onChange={(e) => setSettings({ ...settings, agentUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-black text-slate-600">Windows printer</span>
              <select value={settings.printer} onChange={(e) => setSettings({ ...settings, printer: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select printer</option>
                {printers.map((printer) => (
                  <option key={printer.Name} value={printer.Name}>{printer.Name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-black text-slate-600">Paper width</span>
              <select value={settings.paperWidth} onChange={(e) => setSettings({ ...settings, paperWidth: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="80">80 mm</option>
                <option value="58">58 mm</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-bold text-slate-600">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.autoPrint} onChange={(e) => setSettings({ ...settings, autoPrint: e.target.checked })} />
              Print automatically after sale
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.autoOpenDrawer} onChange={(e) => setSettings({ ...settings, autoOpenDrawer: e.target.checked })} />
              Open drawer automatically
            </label>
          </div>

          {status && <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600">{status}</div>}

          <div className="flex flex-wrap gap-2">
            <button onClick={checkAgent} disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-black">Reconnect</button>
            <button onClick={testPrint} disabled={busy} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-black text-white">Test 80mm print</button>
            <button onClick={testDrawer} disabled={busy} className="rounded-lg bg-amber-500 px-3 py-2 text-xs font-black text-white">Test cash drawer</button>
            <button onClick={save} className="ml-auto rounded-lg bg-brand px-4 py-2 text-xs font-black text-white">Save settings</button>
          </div>
        </div>
      </div>
    </div>
  );
}
