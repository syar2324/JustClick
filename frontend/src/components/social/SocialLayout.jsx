import React, { useState } from 'react';
import { ConversationList } from './ConversationList.jsx';
import { ChatRoom } from './ChatRoom.jsx';
import { useSocialStore } from '../../store/useSocialStore.js';
// No useSocialSocket here — it's registered once in SocialPage.jsx

export function SocialLayout() {
  const { myUsername, setActiveRoom } = useSocialStore();
  const [showLeft, setShowLeft] = useState(true);

  return (
    <div className="flex h-full w-full overflow-hidden bg-gray-950">
      {/* Left sidebar — ConversationList */}
      {showLeft && (
        <ConversationList myUsername={myUsername} />
      )}

      {/* Main area — ChatRoom (+ AI panel built inside) */}
      <div className="flex flex-1 min-w-0 overflow-hidden">
        <ChatRoom
          onBack={() => setActiveRoom(null)}
          showLeft={showLeft}
          onToggleLeft={() => setShowLeft(p => !p)}
        />
      </div>
    </div>
  );
}
