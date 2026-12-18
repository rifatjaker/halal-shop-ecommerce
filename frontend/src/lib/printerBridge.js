export const PRINTER_SETTINGS_KEY = 'nagoya-pos-printer-settings';

export const getPrinterSettings = () => {
  try {
    return {
      agentUrl: 'https://127.0.0.1:18245',
      printer: '',
      paperWidth: '80',
      autoPrint: true,
      autoOpenDrawer: true,
      ...JSON.parse(localStorage.getItem(PRINTER_SETTINGS_KEY) || '{}'),
    };
  } catch {
    return {
      agentUrl: 'https://127.0.0.1:18245',
      printer: '',
      paperWidth: '80',
      autoPrint: true,
      autoOpenDrawer: true,
    };
  }
};

const toBase64 = (bytes) => {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
};

const ascii = (value) => String(value).replace(/[^\x20-\x7E]/g, '?');

export const sendPrinterPayload = async (payload, settings = getPrinterSettings()) => {
  if (!settings.printer) throw new Error('Printer is not selected');
  const response = await fetch(`${settings.agentUrl}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ printer: settings.printer, payload }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Printer agent request failed');
};

export const drawerPayload = () => toBase64(Uint8Array.from([0x1b, 0x70, 0x00, 0x19, 0xfa]));

export const receiptPayload = (receipt) => {
  const width = 48;
  const line = '-'.repeat(width);
  const text = [
    '\nNagoya Cravings',
    'Halal Restaurant & Mart',
    line,
    `Receipt: ${ascii(receipt.no || '')}`,
    `Date: ${ascii(receipt.issued?.toLocaleString?.() || '')}`,
    line,
    ...(receipt.items || []).map((item) => {
      const name = ascii(item.product?.name || '').slice(0, 31);
      const amount = `${item.qty} x ${ascii(Math.round(item.product?.price || 0).toLocaleString('ja-JP'))}`;
      return `${name}\n${amount}`.padEnd(width);
    }),
    line,
    `TOTAL: ${ascii(receipt.total || 0)} JPY`,
    `Payment: ${ascii(receipt.payments?.label || '')}`,
    ...(receipt.payments?.id === 'cash'
      ? [`Tendered: ${ascii(receipt.deposit || 0)} JPY`, `Change: ${ascii(receipt.change || 0)} JPY`]
      : []),
    line,
    'Thank you!\n',
  ].join('\n');
  const textBytes = new TextEncoder().encode(text);
  return toBase64(Uint8Array.from([0x1b, 0x40, 0x1b, 0x61, 0x01, ...textBytes, 0x1b, 0x64, 3, 0x1d, 0x56, 0x41, 0x10]));
};
