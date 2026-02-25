import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { Sidebar } from './components/layout/Sidebar.jsx';
import { TopBar } from './components/layout/TopBar.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { ChatPage } from './pages/ChatPage.jsx';
import { MarketplacePage } from './pages/MarketplacePage.jsx';
import { TasksPage } from './pages/TasksPage.jsx';
import { HistoryPage } from './pages/HistoryPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { SocialPage } from './pages/SocialPage.jsx';
import { ShoppingPage } from './pages/ShoppingPage.jsx';
import { OTTPage } from './pages/OTTPage.jsx';
import { useAgentStore } from './store/useAgentStore.js';
import { useChatStore } from './store/useChatStore.js';

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { fetchAgents, checkOllama } = useAgentStore();
  const { createSession, activeSessionId } = useChatStore();

  useEffect(() => {
    fetchAgents();
    checkOllama();
    // Check Ollama status every 30s
    const interval = setInterval(checkOllama, 30000);
    if (!activeSessionId) createSession();
    return () => clearInterval(interval);
  }, []);

  return (
    <BrowserRouter>
      <div className="flex h-screen overflow-hidden bg-gray-950">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="flex-1 flex flex-col min-w-0 lg:ml-64">
          <TopBar onMenuToggle={() => setSidebarOpen(p => !p)} />
          <main className="flex-1 overflow-y-auto">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/marketplace" element={<MarketplacePage />} />
              <Route path="/tasks" element={<TasksPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/social" element={<SocialPage />} />
              <Route path="/shopping" element={<ShoppingPage />} />
              <Route path="/ott" element={<OTTPage />} />
            </Routes>
          </main>
        </div>
      </div>
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: { background: '#1f2937', color: '#fff', border: '1px solid #374151' },
          success: { iconTheme: { primary: '#4f46e5', secondary: '#fff' } },
        }}
      />
    </BrowserRouter>
  );
}
