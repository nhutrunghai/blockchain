import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

export default function QrScanner({ onScan, onClose }: { onScan: (value: string) => void; onClose: () => void }) {
  const scanner = useRef<Html5Qrcode | null>(null);
  const onScanRef = useRef(onScan);
  const [error, setError] = useState('');

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let active = true;
    const instance = new Html5Qrcode('qr-reader');
    scanner.current = instance;

    instance.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 230, height: 230 } },
      async (decoded) => {
        if (!active) return;
        active = false;
        onScanRef.current(decoded);
        try {
          await instance.stop();
        } catch {
          // The component may already be unmounted after a successful scan.
        }
      },
      () => undefined,
    ).catch((reason: unknown) => {
      if (!active) return;
      const message = reason instanceof Error ? reason.message : 'Không thể mở camera.';
      setError(`Không thể mở camera: ${message}. Hãy cấp quyền camera và dùng HTTPS hoặc localhost.`);
    });

    return () => {
      active = false;
      if (instance.isScanning) {
        void instance.stop().catch(() => undefined);
      }
      scanner.current = null;
    };
  }, []);

  return <div className="space-y-3"><div id="qr-reader" className="overflow-hidden rounded-xl border bg-black" />{error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button onClick={onClose} className="w-full rounded-lg border px-4 py-2 text-sm">Đóng camera</button></div>;
}
