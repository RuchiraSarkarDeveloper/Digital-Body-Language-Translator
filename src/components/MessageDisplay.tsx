import { User } from 'lucide-react';

interface Message {
  id: string;
  content: string;
  cues: string[];
  timestamp: Date;
}

interface MessageDisplayProps {
  messages: Message[];
  showCues: boolean;
}

export function MessageDisplay({ messages, showCues }: MessageDisplayProps) {
  if (messages.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-slate-400 text-sm">
        No messages yet. Start typing to see behavioral analysis in action.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {messages.map((message) => (
        <div key={message.id} className="flex gap-3">
          <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0">
            <User className="w-4 h-4 text-slate-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="bg-white rounded-lg border border-slate-200 p-4">
              <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap break-words">
                {message.content}
              </p>
              {showCues && message.cues.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <div className="text-xs text-slate-500 mb-2">Behavioral Context:</div>
                  <div className="flex flex-wrap gap-2">
                    {message.cues.map((cue, index) => (
                      <span
                        key={index}
                        className="inline-flex items-center px-2 py-1 rounded-md bg-slate-50 text-xs text-slate-600 border border-slate-200"
                      >
                        {cue}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {message.timestamp.toLocaleTimeString()}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
