import { ChangeEvent, useRef, useState } from 'react';
import { ImageUp } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';

export default function QrImageUpload({ onScan }: { onScan: (value: string) => void }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    setLoading(true);
    const scanner = new Html5Qrcode('qr-image-reader');
    try {
      const decoded = await scanner.scanFile(file, true);
      onScan(decoded);
    } catch {
      setError('Không đọc được mã QR trong ảnh. Hãy chọn ảnh rõ hơn và có đủ vùng mã QR.');
    } finally {
      try {
        scanner.clear();
      } catch {
        // The image scanner may already be cleared after scanFile rejects.
      }
      setLoading(false);
    }
  }

  return <div className="trace-qr-upload">
    <input
      ref={inputRef}
      className="sr-only"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      onChange={(event) => void handleFile(event)}
      aria-label="Tải ảnh mã QR"
    />
    <button
      type="button"
      className="trace-rebuild-upload"
      onClick={() => inputRef.current?.click()}
      disabled={loading}
    >
      <ImageUp size={16} aria-hidden="true" />
      {loading ? 'Đang đọc ảnh QR...' : 'Tải ảnh QR'}
    </button>
    <div id="qr-image-reader" className="trace-qr-reader-host" aria-hidden="true" />
    {error && <p className="trace-qr-upload-error" role="alert">{error}</p>}
  </div>;
}
