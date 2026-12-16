'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import classNames from 'classnames';
import { ArrowRight, BookOpen } from 'lucide-react';
import { PageHeader } from '@/components/design';
import { useAuthStore } from '@/stores/useAuthStore';
import { HELP_GUIDE_TOPICS } from '@/config/help-guide';
import { HELP_SECTIONS, helpSectionPath } from '@/config/help-sections';
import { isHelpTopicVisible } from '@/helpers/help-assistant';
import { getTopicFaqs } from '@/helpers/help-page-faqs';

export function HelpIndexPage() {
  const { user } = useAuthStore();

  const sections = useMemo(() => {
    const visibleTopicIds = new Set(
      HELP_GUIDE_TOPICS.filter((topic) => isHelpTopicVisible(topic, user)).map((topic) => topic.id),
    );

    return HELP_SECTIONS.map((section) => {
      const topics = section.topicIds.filter((id) => visibleTopicIds.has(id));
      const faqCount = topics.reduce((sum, topicId) => {
        const topic = HELP_GUIDE_TOPICS.find((item) => item.id === topicId);
        return sum + (topic ? getTopicFaqs(topic).length : 0);
      }, 0);

      return { ...section, topicCount: topics.length, faqCount };
    }).filter((section) => section.topicCount > 0);
  }, [user]);

  const totalTopics = sections.reduce((sum, section) => sum + section.topicCount, 0);

  return (
    <div className="flex flex-col gap-4 sm:gap-6 w-full max-w-[1320px] mx-auto pb-10">
      <PageHeader
        title="Súgó és útmutatók"
        description="Válassz egy témakört — minden modulhoz részletes leírást, lépéseket és mezőmagyarázatokat találsz."
        meta={
          <span className="inline-flex items-center gap-1.5 text-[13px] leading-snug text-[#5A6B84]">
            <BookOpen className="h-4 w-4 shrink-0" />
            {sections.length} témakör · {totalTopics} modul
          </span>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {sections.map((section) => {
          const Icon = section.icon;

          return (
            <Link
              key={section.id}
              href={helpSectionPath(section.slug)}
              className={classNames(
                'group relative overflow-hidden rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-4',
                'flex min-h-11 flex-col gap-4 transition-colors hover:bg-[#F7F9FC]',
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <div
                  className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E3EEF9] text-[#125E9F]"
                >
                  <Icon size={18} strokeWidth={2} />
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#5A6B84] transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold leading-snug text-[#13233B]">{section.title}</h2>
                <p className="text-sm text-[#5A6B84] mt-1.5 leading-relaxed line-clamp-3">
                  {section.cardTeaser}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs leading-snug text-[#5A6B84] pt-3 border-t border-[#D9E2EF]">
                <span>{section.topicCount} modul</span>
                <span className="text-border">·</span>
                <span>{section.faqCount} részletes válasz</span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
