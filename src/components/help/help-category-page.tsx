'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, ChevronLeft, Search } from 'lucide-react';
import { PageHeader } from '@/components/design';
import { useAuthStore } from '@/stores/useAuthStore';
import { HELP_GUIDE_TOPICS, type HelpGuideTopic } from '@/config/help-guide';
import { getHelpSectionBySlug } from '@/config/help-sections';
import { isHelpTopicVisible, searchHelpTopics } from '@/helpers/help-assistant';
import { getTopicFaqs } from '@/helpers/help-page-faqs';
import { HelpTopicPanel } from '@/components/help/help-topic-panel';
import { Input } from '@/components/ui/input';

export function HelpCategoryPage({ categorySlug }: { categorySlug: string }) {
  const { user } = useAuthStore();
  const [query, setQuery] = useState('');
  const section = getHelpSectionBySlug(categorySlug);

  const topics = useMemo(() => {
    if (!section) return [];
    return section.topicIds
      .map((id) => HELP_GUIDE_TOPICS.find((topic) => topic.id === id))
      .filter((topic): topic is HelpGuideTopic => Boolean(topic))
      .filter((topic) => isHelpTopicVisible(topic, user));
  }, [section, user]);

  const searchResults = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed || !section) return null;
    return searchHelpTopics(trimmed, 50, user).filter((result) =>
      section.topicIds.includes(result.topic.id),
    );
  }, [query, user, section]);

  if (!section) {
    return null;
  }

  const visibleTopics = useMemo(() => {
    if (!searchResults) return topics;
    const ids = new Set(searchResults.map((result) => result.topic.id));
    return topics.filter((topic) => ids.has(topic.id));
  }, [topics, searchResults]);

  const defaultOpenIds = useMemo(() => {
    if (searchResults?.length) {
      return new Set(searchResults.slice(0, 3).map((result) => result.topic.id));
    }
    if (visibleTopics.length === 1) return new Set([visibleTopics[0].id]);
    return new Set<string>();
  }, [searchResults, visibleTopics]);

  const totalFaqs = useMemo(
    () => visibleTopics.reduce((sum, topic) => sum + getTopicFaqs(topic).length, 0),
    [visibleTopics],
  );

  return (
    <div className="flex flex-col gap-4 sm:gap-6 w-full max-w-[1320px] mx-auto pb-10">
      <PageHeader
        breadcrumbs={[
          { label: 'Súgó', href: '/help' },
          { label: section.title },
        ]}
        title={section.title}
        description={section.description}
        meta={
          <span className="inline-flex items-center gap-1.5 text-[13px] leading-snug text-[#6E6A82]">
            <BookOpen className="h-4 w-4 shrink-0" />
            {visibleTopics.length} modul · {totalFaqs} részletes válasz
          </span>
        }
        actions={
          <Link
            href="/help"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold leading-snug text-[#5748D6] hover:text-[#211D33] transition-colors"
          >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            Vissza a témakörökhöz
          </Link>
        }
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E6A82] pointer-events-none" />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Keresés a „${section.title}” témakörben…`}
          className="pl-9"
        />
      </div>

      {searchResults && (
        <p className="text-sm text-muted-foreground -mt-2">
          {visibleTopics.length > 0
            ? `${visibleTopics.length} egyező modul`
            : 'Nincs találat ebben a témakörben — próbálj más kulcsszót.'}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {visibleTopics.map((topic) => (
          <HelpTopicPanel
            key={topic.id}
            topic={topic}
            user={user}
            defaultOpen={defaultOpenIds.has(topic.id)}
          />
        ))}
      </div>

      {visibleTopics.length === 0 && (
        <div className="rounded-[10px] border border-dashed border-[#E6E3F2] bg-[#FAF9FF] px-4 py-10 text-center sm:p-[22px] sm:py-12">
          <p className="text-sm text-muted-foreground">
            {searchResults
              ? 'Nincs találat — töröld a keresőt vagy próbálj általánosabb kifejezést.'
              : 'Ehhez a témakörhöz jelenleg nincs elérhető súgó tartalom.'}
          </p>
        </div>
      )}
    </div>
  );
}
