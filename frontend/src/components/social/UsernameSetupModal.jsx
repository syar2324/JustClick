import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { clsx } from 'clsx';

const AVATARS = ['😎', '🦊', '🐼', '🦁', '🐸', '🤖', '👻', '🐉',
                 '🦄', '🐺', '🦋', '🎃', '🧑‍🚀', '🧜', '🦅', '🔥'];

export function UsernameSetupModal({ onConfirm }) {
  const [name, setName]     = useState('');
  const [bio, setBio]       = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [error, setError]   = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed)            { setError('Please enter a username'); return; }
    if (trimmed.length < 2)  { setError('At least 2 characters required'); return; }
    if (trimmed.length > 20) { setError('Max 20 characters'); return; }
    if (!/^[a-zA-Z0-9_ ]+$/.test(trimmed)) {
      setError('Only letters, numbers, spaces and underscores');
      return;
    }
    onConfirm({ username: trimmed, profile: { avatarEmoji: avatar, bio: bio.trim() } });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-8 w-full max-w-sm shadow-2xl">

        {/* Selected avatar preview */}
        <div className="flex justify-center mb-4">
          <div className="w-20 h-20 rounded-full bg-gray-800 border-2 border-indigo-500 flex items-center justify-center text-4xl shadow-lg">
            {avatar}
          </div>
        </div>

        <h2 className="text-white text-xl font-bold text-center mb-1">Welcome to Social Chat</h2>
        <p className="text-gray-400 text-sm text-center mb-5">Pick an avatar and set your name to start.</p>

        {/* Avatar grid */}
        <div className="grid grid-cols-8 gap-1.5 mb-5">
          {AVATARS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => setAvatar(em)}
              className={clsx(
                'w-8 h-8 rounded-lg text-lg flex items-center justify-center transition-all',
                avatar === em
                  ? 'bg-indigo-600/40 ring-2 ring-indigo-500'
                  : 'bg-gray-800 hover:bg-gray-700'
              )}
            >
              {em}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Username */}
          <div>
            <input
              type="text"
              value={name}
              onChange={(e) => { setName(e.target.value); setError(''); }}
              placeholder="Username (e.g. Mohammed)"
              maxLength={20}
              autoFocus
              className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
            />
            {error && <p className="text-red-400 text-xs mt-1">{error}</p>}
          </div>

          {/* Bio (optional) */}
          <input
            type="text"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Short bio (optional)"
            maxLength={80}
            className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
          />

          <button
            type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg py-3 transition-colors flex items-center justify-center gap-2"
          >
            <Check size={16} /> Let's Chat
          </button>
        </form>
      </div>
    </div>
  );
}
