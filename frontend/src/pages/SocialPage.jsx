import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSocialStore } from '../store/useSocialStore.js';
import { useSocialSocket } from '../hooks/useSocialSocket.js';  // listeners ONLY
import { socialActions } from '../social/socialActions.js';
import { SocialLayout } from '../components/social/SocialLayout.jsx';
import { UsernameSetupModal } from '../components/social/UsernameSetupModal.jsx';

export function SocialPage() {
  // Register socket listeners ONCE here — never called again in child components
  useSocialSocket();

  const { myUsername } = useSocialStore();
  const [searchParams] = useSearchParams();

  // Auto-join room from invite link ?room=ROOMID
  useEffect(() => {
    const roomId = searchParams.get('room');
    if (roomId && myUsername) {
      socialActions.joinRoom(roomId.toUpperCase(), myUsername);
    }
  }, [myUsername]);

  return (
    <div className="h-full flex flex-col bg-gray-950">
      {!myUsername && (
        <UsernameSetupModal
          onConfirm={({ username, profile }) => socialActions.setUsername(username, profile)}
        />
      )}
      {myUsername && <SocialLayout />}
    </div>
  );
}
