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
    <div className="pointer-events-none fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-3 landscape:lg:inset-x-auto landscape:lg:bottom-6 landscape:lg:right-6">
      {open && (
        <div
          className={classNames(
            'pointer-events-auto flex max-h-[calc(100dvh-10rem)] w-full max-w-[380px] flex-col rounded-2xl border border-border bg-card shadow-xl landscape:lg:max-h-[calc(100dvh-8rem)]',
            'overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200',
          )}
          role="dialog"
          aria-label="Súgó asszisztens"
        >
          <header className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3 bg-muted/30">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Súgó asszisztens</p>
              <p className="truncate text-xs text-foreground/70">AI · személyre szabott útmutató</p>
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

          <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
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
              <div role="status" className="px-2 py-1 text-xs text-foreground/70">Válasz generálása…</div>
            )}
          </div>

          {messages.length <= 2 && !isThinking && (
            <div className="px-3 pb-2 flex flex-wrap gap-1.5">
              {SUGGESTED_HELP_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => void submitQuestion(question)}
                  className="min-h-11 rounded-full border border-border bg-background px-3 py-2 text-left text-xs text-foreground/80 transition-colors hover:bg-muted/60 hover:text-foreground"
                >
                  {question}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="border-t border-border/60 p-3 flex gap-2 items-end bg-background">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder="Pl. Hogyan rögzítek rezsi számlát?"
              className="max-h-24 min-h-11 flex-1 resize-none rounded-xl border border-input bg-background px-3 py-2.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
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
            'pointer-events-auto hidden h-12 w-12 rounded-full shadow-lg border border-border',
            'bg-card text-foreground hover:bg-muted/80 transition-colors',
            'landscape:lg:flex items-center justify-center',
          )}
          aria-label="Súgó megnyitása"
        >
          <MessageCircleQuestion className="h-5 w-5 text-primary" />
        </button>
      )}
    </div>,
    document.body,
  );
}
