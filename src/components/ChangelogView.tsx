import React from 'react';
import { ArrowLeft, Calendar, CheckCircle2, Sparkles } from 'lucide-react';
import type { ChangelogEntry } from '../types/admin';

interface ChangelogViewProps {
  entries: ChangelogEntry[];
  onBackToWorkspace: () => void;
}

export const ChangelogView: React.FC<ChangelogViewProps> = ({
  entries,
  onBackToWorkspace,
}) => {
  // Public /changelog strictly displays ONLY admin-approved published entries
  const publishedEntries = entries
    .filter((entry) => entry.status === 'published')
    .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#4285F4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-1.5 py-0.5 bg-[#4285F4] text-white font-mono-num text-[10px] font-bold">
              /changelog
            </span>
            <span className="font-mono-num text-[11px] text-[#5F6368]">
              {publishedEntries.length} APPROVED RELEASES
            </span>
          </div>
          <h1 className="text-lg font-bold tracking-tight text-[#202124]">
            What&apos;s New in PinNote
          </h1>
          <p className="text-xs text-[#5F6368]">
            Every release note published here has been reviewed and approved for end users.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToWorkspace}
          className="min-h-[38px] px-3 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Notes</span>
        </button>
      </div>

      {/* Vertical Timeline */}
      {publishedEntries.length === 0 ? (
        <div className="bg-white border border-[#DADCE0] p-6 text-center space-y-2">
          <Sparkles className="w-5 h-5 text-[#5F6368] mx-auto" />
          <p className="text-xs font-semibold text-[#202124]">No published releases yet.</p>
          <p className="text-[11px] text-[#5F6368]">
            Check back soon for approved PinNote updates.
          </p>
        </div>
      ) : (
        <div className="relative pl-4 border-l-2 border-[#DADCE0] space-y-4 ml-2">
          {publishedEntries.map((entry, idx) => {
            const isLatest = idx === 0;
            return (
              <article
                key={entry.id}
                className="relative bg-white border border-[#DADCE0] p-4 space-y-3"
              >
                {/* Timeline square node */}
                <span
                  aria-hidden="true"
                  className="absolute -left-[23px] top-5 w-3 h-3 border-2 border-white"
                  style={{ backgroundColor: isLatest ? '#4285F4' : '#202124' }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DADCE0]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="px-2 py-0.5 font-mono-num text-xs font-bold text-white"
                      style={{ backgroundColor: isLatest ? '#4285F4' : '#202124' }}
                    >
                      {entry.version}
                    </span>
                    {isLatest && (
                      <span className="px-1.5 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
                        LATEST
                      </span>
                    )}
                    <h2 className="text-sm font-bold text-[#202124]">{entry.title}</h2>
                  </div>

                  <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[#5F6368]">
                    <Calendar className="w-3 h-3" />
                    <span>{entry.releaseDate}</span>
                  </span>
                </div>

                <ul className="space-y-2">
                  {entry.changes.map((line, i) => (
                    <li
                      key={`${entry.id}-c-${i}`}
                      className="flex items-start gap-2 text-xs text-[#202124] leading-relaxed"
                    >
                      <CheckCircle2
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: isLatest ? '#4285F4' : '#34A853' }}
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
