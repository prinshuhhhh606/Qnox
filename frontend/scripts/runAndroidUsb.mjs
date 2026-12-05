import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, '..');
const androidDir = path.join(frontendDir, 'android');
const capConfigPath = path.join(frontendDir, 'capacitor.config.json');

const isWifiMode = process.argv.includes('--wifi');
const isLiveMode = process.argv.includes('--live') || isWifiMode;
const ipArg = process.argv.find((arg) => arg.startsWith('--ip='));
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const npxCmd = isWin ? 'npx.cmd' : 'npx';
const gradlewCmd = isWin ? path.join(androidDir, 'gradlew.bat') : path.join(androidDir, 'gradlew');

function findAdb() {
  const sdkRoot = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (isWin ? path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk') : '');
  const candidate = sdkRoot ? path.join(sdkRoot, 'platform-tools', isWin ? 'adb.exe' : 'adb') : '';
  if (candidate && fs.existsSync(candidate)) return candidate;
  return 'adb';
}

function run(cmd, args, cwd = frontendDir) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: isWin,
  });
  if (res.status !== 0) {
    throw new Error(`Command failed: ${cmd} ${args.join(' ')}`);
  }
}

function getConnectedDevices(adb) {
  const out = execSync(`"${adb}" devices`, { encoding: 'utf8' });
  const lines = out.split(/\r?\n/).slice(1).map((l) => l.trim()).filter(Boolean);
  const ready = [];
  const unauthorized = [];
  for (const line of lines) {
    const [serial, state] = line.split(/\s+/);
    if (!serial) continue;
    if (state === 'device') ready.push(serial);
    else if (state === 'unauthorized') unauthorized.push(serial);
  }
  return { ready, unauthorized };
}

function detectLocalWifiIp() {
  if (ipArg) return ipArg.slice('--ip='.length).trim();
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(nets)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) {
        const lower = name.toLowerCase();
        let score = 0;
        if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan')) score += 10;
        if (lower.includes('vethernet') || lower.includes('wsl') || lower.includes('virtual') || lower.includes('vmware')) score -= 10;
        if (addr.address.startsWith('192.168.')) score += 3;
        candidates.push({ address: addr.address, score });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address || 'localhost';
}

(async () => {
  const adb = findAdb();
  const wifiIp = isWifiMode ? detectLocalWifiIp() : null;
  const modeLabel = isWifiMode ? `WIFI LIVE RELOAD (${wifiIp}:3000)` : isLiveMode ? 'USB LIVE DEV RELOAD' : 'PRODUCTION BUNDLE';
  console.log('\n======================================================');
  console.log(`  QNOX ANDROID RUNNER (${modeLabel})`);
  console.log('======================================================\n');

  const { ready, unauthorized } = getConnectedDevices(adb);

  if (unauthorized.length > 0) {
    console.error(`[USB] Phone detected (${unauthorized.join(', ')}) but UNAUTHORIZED.`);
    console.error('Please unlock your phone and tap "Allow" on the USB Debugging popup.\n');
    process.exit(1);
  }

  if (ready.length === 0) {
    console.error('[USB] No Android device or emulator detected.');
    console.error('Connect your phone via USB cable and enable Settings -> Developer Options -> USB Debugging.\n');
    process.exit(1);
  }

  const deviceId = ready[0];
  console.log(`[USB] Target Android device: ${deviceId}`);

  // Forward local Vite (3000) & local Express API (5000) over USB cable
  try {
    execSync(`"${adb}" -s ${deviceId} reverse tcp:3000 tcp:3000`, { stdio: 'ignore' });
    execSync(`"${adb}" -s ${deviceId} reverse tcp:5000 tcp:5000`, { stdio: 'ignore' });
    console.log('[USB] Port forwarding active: phone localhost:3000 -> PC:3000 & phone localhost:5000 -> PC:5000');
  } catch (err) {
    console.warn('[USB] Could not setup adb reverse:', err.message);
  }

  const originalCapConfig = fs.readFileSync(capConfigPath, 'utf8');

  try {
    if (isLiveMode) {
      const liveUrl = isWifiMode ? `http://${wifiIp}:3000` : 'http://localhost:3000';
      console.log(`[Live Mode] Ensure "npm start" is running in another terminal (${liveUrl}).`);
      const cfg = JSON.parse(originalCapConfig);
      cfg.server = {
        ...(cfg.server || {}),
        url: liveUrl,
        cleartext: true,
        androidScheme: 'http',
      };
      fs.writeFileSync(capConfigPath, JSON.stringify(cfg, null, 2));
      run(npxCmd, ['cap', 'sync', 'android'], frontendDir);
    } else {
      run(npmCmd, ['run', 'build'], frontendDir);
      run(npxCmd, ['cap', 'sync', 'android'], frontendDir);
    }

    run(gradlewCmd, ['assembleDebug'], androidDir);

    const apkPath = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
    console.log(`\n[USB] Installing ${apkPath} on ${deviceId}...`);

    const installRes = spawnSync(adb, ['-s', deviceId, 'install', '-r', apkPath], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    process.stdout.write(installRes.stdout || '');
    process.stderr.write(installRes.stderr || '');

    if (installRes.status !== 0) {
      const combined = `${installRes.stdout || ''}\n${installRes.stderr || ''}`;
      if (combined.includes('INSTALL_FAILED_USER_RESTRICTED')) {
        console.error('\n[FIX NEEDED ON PHONE] Your phone blocked USB install (INSTALL_FAILED_USER_RESTRICTED).');
        console.error('On Xiaomi / Redmi / POCO phones:');
        console.error('  1. Open Settings -> Additional settings -> Developer options');
        console.error('  2. Turn ON "Install via USB" (and "USB debugging (Security settings)" if listed)');
        console.error('  3. Unlock screen & accept the "Install" prompt when running npm run android again.\n');
      }
      process.exit(1);
    }

    console.log('[USB] Launching QNOX Gym on phone...');
    run(adb, ['-s', deviceId, 'shell', 'am', 'start', '-W', '-n', 'com.qnox.gym/.MainActivity'], frontendDir);

    console.log('\n[READY] App is running on your phone!');
    console.log('[DEBUG] Open Chrome on PC -> chrome://inspect/#devices to see live Console, Network & bugs!\n');
  } finally {
    if (isLiveMode) {
      fs.writeFileSync(capConfigPath, originalCapConfig);
    }
  }
})();
