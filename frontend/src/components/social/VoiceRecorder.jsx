import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Send, Trash2 } from 'lucide-react';
import { clsx } from 'clsx';

function formatDuration(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export function VoiceRecorder({ onSend, onCancel }) {
  const [phase, setPhase] = useState('idle'); // idle | recording | preview
  const [duration, setDuration] = useState(0);
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioBlob, setAudioBlob] = useState(null);
  const mrRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const chunksRef = useRef([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mrRef.current = mr;
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        setPhase('preview');
        stream.getTracks().forEach(t => t.stop());
      };
      mr.start(100);
      setDuration(0);
      setPhase('recording');
      timerRef.current = setInterval(() => setDuration(d => d + 1), 1000);
    } catch {
      alert('Microphone access denied.');
    }
  };

  const stopRecording = () => {
    clearInterval(timerRef.current);
    if (mrRef.current?.state === 'recording') mrRef.current.stop();
  };

  const handleSend = () => {
    if (!audioBlob) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      onSend({ type: 'voice', url: e.target.result, duration });
    };
    reader.readAsDataURL(audioBlob);
    cleanup();
  };

  const handleDiscard = () => { cleanup(); onCancel(); };

  const cleanup = () => {
    clearInterval(timerRef.current);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null); setAudioBlob(null); setDuration(0); setPhase('idle');
  };

  useEffect(() => () => cleanup(), []);

  if (phase === 'idle') {
    return (
      <button
        onClick={startRecording}
        title="Record voice note"
        className="w-9 h-9 rounded-xl flex items-center justify-center bg-gray-800 border border-gray-700 text-gray-400 hover:text-red-400 hover:border-red-500 transition-colors"
      >
        <Mic size={16} />
      </button>
    );
  }

  if (phase === 'recording') {
    return (
      <div className="flex items-center gap-2 bg-gray-800 border border-red-500/50 rounded-xl px-3 py-1.5">
        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
        <span className="text-red-400 text-xs font-mono min-w-[36px]">{formatDuration(duration)}</span>
        <button
          onClick={stopRecording}
          className="text-gray-400 hover:text-white ml-1"
          title="Stop recording"
        >
          <Square size={14} />
        </button>
        <button onClick={handleDiscard} className="text-gray-500 hover:text-red-400">
          <Trash2 size={13} />
        </button>
      </div>
    );
  }

  // preview
  return (
    <div className="flex items-center gap-2 bg-gray-800 border border-indigo-500/50 rounded-xl px-3 py-1.5">
      <audio src={audioUrl} controls className="h-7 w-32 accent-indigo-500" />
      <span className="text-gray-400 text-xs font-mono">{formatDuration(duration)}</span>
      <button onClick={handleSend} className="text-indigo-400 hover:text-indigo-300">
        <Send size={14} />
      </button>
      <button onClick={handleDiscard} className="text-gray-500 hover:text-red-400">
        <Trash2 size={13} />
      </button>
    </div>
  );
}
