'use client';

import { useEffect, useRef, useState } from 'react';
import { useChatBot } from '@/hooks/useChatBot';
import { Icon, inputCls } from './admin/ui';

function BotTile() {
  return (
    <span className="w-8 h-8 rounded-xl bg-jdred/15 border border-jdred/20 text-[#ff6b6b] flex items-center justify-center shrink-0">
      <Icon name="bot" size={16} />
    </span>
  );
}

export default function ChatPanel() {
  const [input, setInput] = useState('');
  const { messages, loading, error, sendMessage, clearError } = useChatBot();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!input.trim() || loading) return;
    sendMessage(input);
    setInput('');
  }

  return (
    <div className="panel flex flex-col h-[calc(100dvh-220px)] min-h-[420px] overflow-hidden">
      <div ref={listRef} className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 md:px-5 md:py-5 flex flex-col gap-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center text-center flex-1 px-4 py-8">
            <span className="w-12 h-12 rounded-2xl bg-jdred/15 border border-jdred/20 text-[#ff6b6b] flex items-center justify-center mb-3">
              <Icon name="sparkles" size={22} />
            </span>
            <div className="font-semibold">Ask the JD Sales Bot</div>
            <p className="text-sm text-white/45 mt-1.5 max-w-sm">
              Ask about sales, top products, revenue, margins, or inventory —
              e.g. &ldquo;what are my top sellers?&rdquo; or &ldquo;what&apos;s
              my average margin?&rdquo;
            </p>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <div
              key={i}
              className="self-end max-w-[85%] rounded-2xl rounded-br-md bg-white/[0.08] px-4 py-2.5 text-sm text-white whitespace-pre-wrap break-words"
            >
              {m.content}
            </div>
          ) : (
            <div key={i} className="self-start flex items-start gap-2.5 max-w-[92%] md:max-w-[85%] min-w-0">
              <BotTile />
              <div className="min-w-0 rounded-2xl rounded-tl-md border border-white/[0.06] bg-white/[0.03] px-4 py-2.5 text-sm text-white/90 whitespace-pre-wrap break-words">
                {m.content}
              </div>
            </div>
          )
        )}
        {loading && (
          <div className="self-start flex items-center gap-2.5">
            <BotTile />
            <div className="rounded-2xl rounded-tl-md border border-white/[0.06] bg-white/[0.03] px-4 py-3 text-sm text-white/45 flex items-center gap-2">
              <span className="flex gap-1" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-pulse" />
                <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-pulse [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-pulse [animation-delay:300ms]" />
              </span>
              Thinking...
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mx-3 md:mx-5 mb-2 rounded-xl border border-jdred/25 bg-jdred/10 px-3.5 py-2 text-xs text-[#ff8a8a] flex justify-between items-center gap-2 shrink-0">
          <span className="flex items-center gap-2 min-w-0">
            <Icon name="alert" size={14} />
            <span className="min-w-0 break-words">{error}</span>
          </span>
          <button onClick={clearError} className="shrink-0 font-semibold text-white/70 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/[0.06] p-3 shrink-0">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question..."
          className={`${inputCls} flex-1 min-w-0 rounded-full px-4 text-base md:text-sm`}
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={loading || !input.trim()}
          className="w-10 h-10 rounded-full bg-jdred text-white flex items-center justify-center shrink-0 hover:brightness-110 transition-all disabled:opacity-40 disabled:hover:brightness-100"
        >
          <Icon name="send" size={16} />
        </button>
      </form>
    </div>
  );
}
