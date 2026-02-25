import React, { useEffect, useRef } from 'react';
import EmojiPicker from 'emoji-picker-react';

export function EmojiPickerPopup({ onSelect, onClose, position = 'top' }) {
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  return (
    <div
      ref={ref}
      className={`absolute z-50 ${position === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'} right-0`}
    >
      <EmojiPicker
        theme="dark"
        onEmojiClick={(data) => { onSelect(data); onClose(); }}
        skinTonesDisabled
        searchDisabled={false}
        height={380}
        width={320}
        previewConfig={{ showPreview: false }}
      />
    </div>
  );
}
