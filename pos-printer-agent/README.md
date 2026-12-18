# Nagoya POS Printer Agent

Local Windows service for USB ESC/POS thermal printers and an RJ11 cash drawer.

## Requirements

- Windows 10 or 11
- Node.js 18+
- Printer installed in Windows
- MUNBYN ITPP072 or another ESC/POS-compatible printer
- Cash drawer connected to printer's RJ11 drawer port

## Start

For the hosted HTTPS POS site, create a local trusted certificate first:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\generate-cert.ps1
```

Import `cert.pem` into Windows **Current User > Trusted Root Certification Authorities** (normally via `certlm.msc`/Certificate Import for Local Machine requires admin). Open `https://127.0.0.1:18245/status` once and accept/trust it, then start:

```powershell
cd pos-printer-agent
npm start
```

The agent listens only on `127.0.0.1:18245`. HTTPS is required for the hosted HTTPS dashboard; HTTP is only a fallback for local development.

Open the Manager Dashboard, select **Printer & drawer**, reconnect, select the Windows printer name, and use test print/test drawer.

## Windows printer

Install the MUNBYN printer in Windows and confirm it appears in Settings > Bluetooth & devices > Printers & scanners. The agent uses the Windows spooler, not a direct USB library.

The current ESC/POS drawer pulse is `ESC p 0 25 250`. Compatibility and voltage/pinout must be confirmed against the drawer and printer manuals before regular use.

## Remote dashboard

The dashboard is hosted remotely, but browser code can call this agent only through the POS PC's local `http://127.0.0.1:18245` address. Run the agent on every POS PC.
