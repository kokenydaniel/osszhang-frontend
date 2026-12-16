'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import classNames from 'classnames';
import { BookOpen, MessageCircleQuestion, Send, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/useAuthStore';
import { needsHouseholdOnboarding } from '@/helpers/household-onboarding';
import {
  SUGGESTED_HELP_QUESTIONS,
  askHelpAssistant,
  type HelpAssistantMessage,
} from '@/helpers/help-assistant';
import { HelpMessageBubble } from '@/components/help/help-message-bubble';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const WELCOME_MESSAGE: HelpAssistantMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Szia! Az alkalmazás használatában segítek — modulok, beállítások, csomagok, adatfelvitel. A válaszok a te csomagodhoz és jogosultságaidhoz igazodnak.',
};

export function HelpAssistantWidget() {
  const { user } = useAuthStore();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    // Close the panel on navigation so it never covers the new page.
    setLastPathname(pathname);
    setOpen(false);
  }
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<HelpAssistantMessage[]>([WELCOME_MESSAGE]);
  const [isThinking, setIsThinking] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const hidden = !user || needsHouseholdOnboarding(user);

  useEffect(() => {
    const openHelp = () => setOpen(true);
    window.addEventListener('osszhang:open-help', openHelp);
    return () => window.removeEventListener('osszhang:open-help', openHelp);
  }, []);

  const scrollToBottom = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, []);

  useEffect(() => {
    if (open) {
      scrollToBottom();
      const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open, messages, scrollToBottom]);

  const submitQuestion = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || isThinking) return;

      const userMessage: HelpAssistantMessage = {
        id: createId('user'),
        role: 'user',
        text: trimmed,
      };

      setMessages((prev) => [...prev, userMessage]);
      setInput('');
      setIsThinking(true);

      try {
        const history = [...messages, userMessage]
          .filter((message) => message.id !== 'welcome')
          .slice(-12)
          .map((message) => ({
            role: message.role,
            content: message.text,
          }));

        const reply = await askHelpAssistant(trimmed, history);
        setMessages((prev) => [...prev, reply]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: createId('assistant-error'),
            role: 'assistant',
            text: 'Váratlan hiba történt. Próbáld újra, vagy nézd meg a részletes Súgó oldalt.',
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    },
    [isThinking, messages],
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitQuestion(input);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitQuestion(input);
    }
  };

  if (hidden || !mounted) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-3 lg:inset-x-auto lg:bottom-6 lg:right-6">
      {open && (
        <div
          className={classNames(
            'pointer-events-auto flex max-h-[calc(100dvh-10rem-env(safe-area-inset-bottom))] w-full max-w-[380px] flex-col rounded-[10px] border border-[#D9E2EF] bg-white text-[#13233B] shadow-xl lg:max-h-[calc(100dvh-8rem)]',
            'overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200',
          )}
          role="dialog"
          aria-label="Súgó asszisztens"
        >
          <header className="flex items-center justify-between gap-3 border-b border-[#D9E2EF] px-4 py-2.5 bg-white">
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug text-[#13233B]">Súgó asszisztens</p>
              <p className="mt-0.5 truncate text-xs leading-snug text-[#5A6B84]">AI · személyre szabott útmutató</p>
            </div>
            <div className="flex items-center gap-1">
              <Button asChild variant="ghost" size="icon" className="h-11 w-11" title="Részletes súgó" aria-label="Részletes súgó">
                <Link href="/help">
                  <BookOpen className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11"
                onClick={() => setOpen(false)}
                aria-label="Bezárás"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </header>

          <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
            {messages.map((message) => (
              <HelpMessageBubble
                key={message.id}
                role={message.role}
                text={message.text}
                access={message.access}
                pricingHref={message.pricingHref}
                links={message.links}
                rejected={message.rejected}
                compact
              />
            ))}
            {isThinking && (
              <div role="status" className="px-2 py-1 text-xs text-[#5A6B84]">Válasz generálása…</div>
            )}
          </div>

          {messages.length <= 2 && !isThinking && (
            <div className="px-4 pb-3 flex flex-wrap gap-2">
              {SUGGESTED_HELP_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => void submitQuestion(question)}
                  className="inline-flex min-h-11 items-center rounded-full border border-[#D9E2EF] bg-white px-3.5 py-1.5 text-left text-[13px] font-bold leading-snug text-[#13233B] transition-colors hover:bg-[#EEF4FB]"
                >
                  {question}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="border-t border-[#D9E2EF] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex gap-2 items-end bg-white">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder="Pl. Hogyan rögzítek rezsi számlát?"
              className="max-h-24 min-h-11 flex-1 resize-none text-base sm:text-sm"
              disabled={isThinking}
            />
            <Button
              type="submit"
              size="icon"
              className="h-11 w-11 shrink-0"
              disabled={!input.trim() || isThinking}
              aria-label="Kérdés elküldése"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={classNames(
            'pointer-events-auto hidden h-12 w-12 rounded-full border border-[#D9E2EF] bg-white',
            'bg-white text-[#13233B] hover:bg-[#EEF4FB] transition-colors',
            'lg:flex items-center justify-center',
          )}
          aria-label="Súgó megnyitása"
        >
          <MessageCircleQuestion className="h-5 w-5 text-[#1673C4]" />
        </button>
      )}
    </div>,
    document.body,
  );
}
