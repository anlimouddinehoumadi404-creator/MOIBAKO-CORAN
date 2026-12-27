import React, { useMemo } from 'react';
import { getTajweedRuleInfo, parseTajweedSegments, TAJWEED_LEGEND } from '../utils/quranLibraryUtils';

interface TajweedArabicTextProps {
  raw: string;
  isDarkSurface: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Pure React renderer for Al-Quran Cloud `quran-tajweed` markup.
 * Preserves every Arabic character verbatim with zero innerHTML.
 */
export const TajweedArabicText: React.FC<TajweedArabicTextProps> = ({
  raw,
  isDarkSurface,
  className,
  style,
}) => {
  const segments = useMemo(() => parseTajweedSegments(raw), [raw]);

  return (
    <p className={className} style={style} dir="rtl">
      {segments.map((seg, idx) => {
        const rule = getTajweedRuleInfo(seg.ruleCode);
        if (!rule) {
          return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
        }
        return (
          <span
            key={idx}
            title={`${rule.label} — ${rule.description}`}
            style={{ color: isDarkSurface ? rule.colorDark : rule.colorLight }}
          >
            {seg.text}
          </span>
        );
      })}
    </p>
  );
};

interface TajweedLegendProps {
  isDarkSurface: boolean;
}

export const TajweedLegend: React.FC<TajweedLegendProps> = ({ isDarkSurface }) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 pt-3 border-t border-[var(--border-hairline)]">
      {TAJWEED_LEGEND.slice(0, 12).map((item) => (
        <div key={item.code} className="flex items-start gap-2 text-xs">
          <span
            className="w-2.5 h-2.5 mt-1 shrink-0"
            style={{ backgroundColor: isDarkSurface ? item.colorDark : item.colorLight }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-medium leading-tight truncate">{item.label}</p>
            <p className="opacity-70 leading-tight truncate">{item.description}</p>
          </div>
        </div>
      ))}
    </div>
  );
};
