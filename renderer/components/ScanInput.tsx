import React, { useState, useRef, useEffect } from 'react';
import USBReaderStatus from './USBReaderStatus';

interface Props {
  onScan: (uid: string) => void;
}

export default function ScanInput({ onScan }: Props) {
  const [uid, setUid] = useState('');
  const [isSending, setIsSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanBufferRef = useRef('');
  const scanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    // Auto-focus input on mount
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    // Capture keyboard-wedge scanners (HID keyboard mode)
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      if (scanTimerRef.current) {
        window.clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }

      if (e.key === 'Enter') {
        const buffered = scanBufferRef.current.trim();
        scanBufferRef.current = '';

        if (buffered.length >= 4) {
          void onScan(buffered);
        }
        return;
      }

      if (e.key.length === 1) {
        scanBufferRef.current += e.key;
        // Reset buffer if no keys for 100ms (typical scan burst)
        scanTimerRef.current = window.setTimeout(() => {
          scanBufferRef.current = '';
        }, 100);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      if (scanTimerRef.current) {
        window.clearTimeout(scanTimerRef.current);
      }
    };
  }, [onScan]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUid = uid.trim();
    if (!trimmedUid || isSending) {
      return;
    }

    setIsSending(true);
    try {
      await onScan(trimmedUid);
      setUid('');
      inputRef.current?.focus();
    } catch (error) {
      console.error('Error sending scan:', error);
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* USB Reader Status */}
      <USBReaderStatus onScanDetected={onScan} />

      {/* Manual Input */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Ръчно въвеждане</h2>
        <p className="text-sm text-gray-600 mb-6">
          Въведете UID на картата ръчно или използвайте USB reader-а по-горе
        </p>

        <form onSubmit={handleSubmit}>
          <div className="flex gap-3">
            <input
              ref={inputRef}
              type="text"
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Въведете card_uid..."
              disabled={isSending}
              className="flex-1 px-4 py-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              autoFocus
            />
            <button
              type="submit"
              disabled={!uid.trim() || isSending}
              className="px-6 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
            >
              {isSending ? 'Изпращане...' : 'Изпрати'}
            </button>
          </div>
        </form>

        <div className="mt-4 text-xs text-gray-500">
          <p>💡 Натиснете Enter за бързо изпращане</p>
        </div>
      </div>
    </div>
  );
}
