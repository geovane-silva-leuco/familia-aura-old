import ChatInterface from '@/components/ChatInterface';

const ChatPage = () => {
  return (
    <div className="h-full flex flex-col">
      <div className="border-b border-border px-6 py-4 flex items-center gap-3">
        <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center">
          <span className="text-primary-foreground text-sm font-bold">A</span>
        </div>
        <div>
          <h1 className="text-base font-semibold text-foreground">Aura</h1>
          <p className="text-xs text-muted-foreground">Sua assistente pessoal</p>
        </div>
      </div>
      <ChatInterface />
    </div>
  );
};

export default ChatPage;
