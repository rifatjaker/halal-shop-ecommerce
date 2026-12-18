# Nagoya POS Printer Agent

Local Windows service for USB ESC/POS thermal printers and an RJ11 cash drawer.

## Requirements

- Windows 10 or 11
- Node.js 18+
- Printer installed in Windows
- MUNBYN ITPP072 or another ESC/POS-compatible printer
- Cash drawer connected to printer's RJ11 drawer port

## Start

```powershell
cd pos-printer-agent
npm start
```

The agent listens only on `127.0.0.1:18245`.

Open the Manager Dashboard, select **Printer & drawer**, reconnect, select the Windows printer name, and use test print/test drawer.

## Windows printer

Install the MUNBYN printer in Windows and confirm it appears in Settings > Bluetooth & devices > Printers & scanners. The agent uses the Windows spooler, not a direct USB library.

The current ESC/POS drawer pulse is `ESC p 0 25 250`. Compatibility and voltage/pinout must be confirmed against the drawer and printer manuals before regular use.

## Remote dashboard

The dashboard is hosted remotely, but browser code can call this agent only through the POS PC's local `http://127.0.0.1:18245` address. Run the agent on every POS PC.
