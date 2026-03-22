import { useState } from 'react';
import ChatInterface from '@/components/ChatInterface';
import ChatFolderSidebar from '@/components/ChatFolderSidebar';

const ChatPage = () => {
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);

  return (
    <div className="h-full flex">
      {/* Folder sidebar */}
      <div className="w-52 border-r border-border bg-muted/30 flex-shrink-0 overflow-y-auto hidden md:block">
        <div className="p-3 border-b border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Conversas</h3>
        </div>
        <ChatFolderSidebar activeFolderId={activeFolderId} onSelectFolder={setActiveFolderId} />
      </div>

      {/* Chat area */}
        <div className="flex-1 flex flex-col min-w-0">
        <div className="border-b border-border px-6 py-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center">
            <span className="text-primary-foreground text-sm font-bold">A</span>
          </div>
          <div>
            <h1 className="text-base font-semibold text-foreground">Aura</h1>
            <p className="text-xs text-muted-foreground">Sua assistente pessoal</p>
          </div>
        </div>
         <ChatInterface folderId={activeFolderId} onSelectFolder={setActiveFolderId} />
      </div>
    </div>
  );
};

export default ChatPage;
