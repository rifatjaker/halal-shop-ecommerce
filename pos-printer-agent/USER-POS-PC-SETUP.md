# Nagoya POS - User POS PC Printer & Cash Drawer Setup

This manual is for the user/store POS PC. Printer and cash drawer setup must be completed on the POS PC that is physically connected to the MUNBYN printer.

## 1. Hardware and software requirements

- Windows 10 or Windows 11 POS PC
- MUNBYN thermal receipt printer model ITPP072
- 80 mm thermal paper
- MUNBYN printer USB connection to the POS PC
- Cash drawer connected to the printer through a compatible RJ11 cable
- Node.js 18 or later
- Internet access
- A printer and cash drawer with compatible voltage and RJ11 pinout

The printer/drawer must be connected to the POS PC as follows:

```text
POS PC -> USB -> MUNBYN printer -> RJ11 cable -> cash drawer
```

Do not connect or test the drawer until voltage/pinout compatibility is confirmed by the drawer and printer manuals.

## 2. Copy the printer agent to the POS PC

Copy the `pos-printer-agent` folder to a stable path, for example:

```text
C:\NagoyaPOS\pos-printer-agent
```

The folder must include:

- `server.js`
- `send-printer.ps1`
- `generate-cert.ps1`
- `package.json`
- `README.md`

Do not rename or remove these files.

## 3. Install Node.js

Install Node.js 18 or later on the POS PC.

Open PowerShell or Command Prompt and verify:

```powershell
node --version
npm.cmd --version
```

Both commands should show a version number. If Node.js is not recognized, restart Windows or add the Node.js installation directory to `PATH`.

## 4. Install the MUNBYN printer in Windows

1. Connect the MUNBYN printer to the POS PC using USB.
2. Power on the printer.
3. Open **Settings > Bluetooth & devices > Printers & scanners**.
4. Confirm MUNBYN/ITPP072 is listed.
5. If it is not listed, install the MUNBYN Windows driver supplied for ITPP072.
6. Set the printer paper/driver size to 80 mm.
7. Print one Windows test page.

Record the exact Windows printer name shown in Printers & scanners. It may differ from the model name.

## 5. Prepare the local HTTPS printer agent

Open PowerShell and change to the copied folder:

```powershell
cd "C:\NagoyaPOS\pos-printer-agent"
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\generate-cert.ps1
```

`generate-cert.ps1` creates:

- `cert.pem`
- `key.pem`

OpenSSL or Git for Windows is required. If OpenSSL is not found, install Git for Windows or OpenSSL and run the command again.

## 6. Trust the local certificate

1. Press `Win+R`, enter `certmgr.msc`, and press Enter.
2. Expand **Trusted Root Certification Authorities**.
3. Right-click **Certificates**.
4. Select **All Tasks > Import**.
5. Select `C:\NagoyaPOS\pos-printer-agent\cert.pem`.
6. Choose **Trusted Root Certification Authorities** as the destination store.
7. Complete the import.

If the browser is running under a different Windows account, import the certificate for the account used to run Chrome/Edge.

If certificate import policy is restricted, ask the POS PC administrator or IT support to approve it.

## 7. Start the printer agent

In PowerShell:

```powershell
cd "C:\NagoyaPOS\pos-printer-agent"
npm.cmd start
```

The terminal should show:

```text
Nagoya POS Printer Agent listening on https://127.0.0.1:18245
```

Keep this terminal open while using the POS. Closing it stops printing and drawer control.

Do not open the folder or agent on the developer PC for user-PC hardware. The agent must run on the physically connected POS PC.

## 8. Verify the agent

Open Chrome or Edge and visit:

```text
https://127.0.0.1:18245/status
```

It should show an agent status JSON response and not a certificate warning.

In PowerShell, verify:

```powershell
Invoke-RestMethod "https://127.0.0.1:18245/status"
Invoke-RestMethod "https://127.0.0.1:18245/printers"
```

The printer list should include the MUNBYN printer name recorded in step 4.

## 9. Configure printer/drawer in the hosted POS

Open the deployed POS:

```text
https://soft.a2technologiesbd.com/NagoyaCravings/pos
```

This URL must run the same/new frontend build containing **Printer & drawer**.

After manager/admin login:

1. Open **Manager Dashboard**.
2. Select **Printer & drawer**.
3. Set the agent URL to:

   ```text
   https://127.0.0.1:18245
   ```

4. Select **Reconnect**.
5. Select the exact MUNBYN Windows printer name.
6. Select paper width **80 mm**.
7. Select **Save settings**.

If Chrome/Edge asks for local network/private network access, allow it for the Nagoya POS site.

## 10. Test printer and cash drawer

With the printer powered on and 80 mm paper loaded:

1. Select **Test 80mm print**.
2. Confirm a readable receipt prints.

Only after drawer voltage, cable, and printer/drawer pinout are confirmed compatible:

1. Connect drawer RJ11 cable to the printer drawer port.
2. Select **Test cash drawer**.
3. Confirm the drawer receives and opens from the pulse.

Stop testing if there is:

- Burning or overheating
- Smoke or unusual smell
- Incorrect voltage
- Repeated circuit/breaker or fuse behavior
- Cable/pinout mismatch

Disconnect power and get supplier/manufacturer or qualified technician confirmation.

## 11. Enable POS behavior

In **Printer & drawer**:

- Enable **Print automatically after sale** for automatic receipt printing.
- Enable **Open drawer automatically** for cash sale drawer control.
- Leave only the required options enabled if testing should be manual.

The settings are stored in the POS browser profile on the POS PC. Clearing browser site data will remove them.

## 12. Optional: start agent automatically

For normal store use, configure `pos-printer-agent` to start when Windows signs in.

### Windows Task Scheduler method

1. Open **Task Scheduler**.
2. Select **Create Basic Task**.
3. Name: `Nagoya POS Printer Agent`.
4. Trigger: **When I log on**.
5. Action: **Start a program**.
6. Program/script:

   ```text
   C:\Program Files\nodejs\node.exe
   ```

7. Add arguments:

   ```text
   server.js
   ```

8. Start in:

   ```text
   C:\NagoyaPOS\pos-printer-agent
   ```

9. Finish and run the task once.

The exact Node.js path may differ. Confirm it with:

```powershell
(Get-Command node.exe).Source
```

Use the returned path in Task Scheduler.

## 13. Troubleshooting

### Agent terminal does not start

- Run `npm.cmd start`, not `npm start`, if PowerShell is blocked.
- Use `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`.
- Verify Node.js with `node --version`.
- Run the folder from the exact `C:\NagoyaPOS\pos-printer-agent` path.

### Certificate warning or `net::ERR_CERT_AUTHORITY_INVALID`

- Import `cert.pem` into Trusted Root Certification Authorities.
- Confirm `CN=127.0.0.1` and SAN for `127.0.0.1`/localhost.
- Close and reopen Chrome/Edge.
- Re-run `generate-cert.ps1` and import the newly generated `cert.pem` if the certificate changed.

### Hosted HTTPS POS cannot connect to local agent

- Confirm the agent is running.
- Confirm `https://127.0.0.1:18245/status` works locally.
- Confirm remote frontend build contains Printer & drawer integration.
- Allow local/private network access prompt.
- Check Chrome/Edge site settings and reset blocked permission for the Nagoya POS site.
- Open DevTools > Console and Network for the exact error.
- Some Chrome/Edge versions require an explicit local-network/private-network permission; if it remains blocked, test an updated browser or use a local-supported deployment/agent architecture.

### Windows printer not in dropdown

- Confirm printer is visible in Windows Printers & scanners.
- Confirm Windows printer name is readable by agent:

  ```powershell
  Get-CimInstance Win32_Printer | Select-Object Name,PortName,Default
  ```

- Reinstall/repair MUNBYN Windows driver.
- Restart printer agent and reconnect.

### Test print fails

- Confirm printer is online, has paper, and Windows test page works.
- Select exact Windows printer name.
- Confirm RAW printing/ESC/POS support and installed vendor driver.
- Try the correct installed MUNBYN printer name if duplicates exist.

### Drawer does not open

- Stop and verify drawer voltage and RJ11 cable/pinout compatibility.
- Confirm printer has an RJ11 drawer port.
- Confirm drawer cable is fully inserted at both ends.
- Confirm printer manual's ESC/POS drawer-kick command and pulse settings.
- Test only after compatibility is confirmed.
- Do not apply 24V drawer power to a 12V drawer or unknown hardware.

## 14. Developer handoff checklist

Before store use, confirm:

- [ ] Remote frontend deployment is updated.
- [ ] Agent files and certificate exist on the POS PC.
- [ ] Windows printer installed and 80 mm selected.
- [ ] Agent is running.
- [ ] Local status page opens without certificate warning.
- [ ] Printer dropdown contains MUNBYN.
- [ ] Test print works.
- [ ] Drawer voltage/pinout/cable compatibility confirmed.
- [ ] Drawer test works.
- [ ] Automatic sale print/drawer behavior tested.
- [ ] Task/Startup configuration tested after Windows reboot.
- [ ] Agent terminal or Windows Startup task is running during POS use.
