import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Volume2, AlertCircle } from 'lucide-react';

const SCAN_COOLDOWN_MS = 1500;
const SCANNER_ELEMENT_ID = 'pos-barcode-scanner-region';

export function playBeepSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(1100, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.12);
    setTimeout(() => ctx.close().catch(() => {}), 250);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export default function BarcodeScannerPanel({ onScan, onClose }) {
  const scannerRef = useRef(null);
  const lastScanRef = useRef({ code: '', time: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [cameraError, setCameraError] = useState('');
  const [lastScannedCode, setLastScannedCode] = useState('');
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const html5QrCode = new Html5Qrcode(SCANNER_ELEMENT_ID);
    scannerRef.current = html5QrCode;

    async function startCamera() {
      try {
        setStarting(true);
        setCameraError('');

        await html5QrCode.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 260, height: 120 },
            aspectRatio: 1.777,
          },
          (decodedText) => {
            const code = decodedText.trim();
            const now = Date.now();
            // 1.5s double-scan cooldown
            if (
              code === lastScanRef.current.code &&
              now - lastScanRef.current.time < SCAN_COOLDOWN_MS
            ) {
              return;
            }
            lastScanRef.current = { code, time: now };
            playBeepSound();
            setLastScannedCode(code);
            onScanRef.current(code);
          },
          () => {
            // Ignore per-frame decode misses
          }
        );

        if (isMounted) setStarting(false);
      } catch (err) {
        if (isMounted) {
          setStarting(false);
          setCameraError(
            err?.message ||
              'Could not access webcam. Please allow camera permissions and ensure no other app is using it.'
          );
        }
      }
    }

    startCamera();

    return () => {
      isMounted = false;
      const instance = scannerRef.current;
      if (instance && instance.isScanning) {
        instance
          .stop()
          .then(() => instance.clear())
          .catch(() => {});
      }
    };
  }, []);

  return (
    <div className="bg-white border border-sky-200 rounded-xl p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-500 animate-pulse" />
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-sky-500" />
            Webcam Barcode Scanner Active
          </h3>
          <span className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
            <Volume2 className="w-3 h-3" />
            1.5s cooldown &amp; beep
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
        >
          <CameraOff className="w-3.5 h-3.5" />
          Stop Scanner
        </button>
      </div>

      {cameraError ? (
        <div className="flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{cameraError}</span>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-lg bg-slate-900 max-w-md mx-auto">
          {starting && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-900/80 text-white text-sm">
              Starting camera...
            </div>
          )}
          <div id={SCANNER_ELEMENT_ID} className="w-full min-h-[200px]" />
        </div>
      )}

      {lastScannedCode && (
        <p className="mt-2.5 text-center text-xs text-slate-600">
          Last scanned barcode:{' '}
          <span className="font-mono font-semibold text-sky-600">{lastScannedCode}</span>
        </p>
      )}
    </div>
  );
}
