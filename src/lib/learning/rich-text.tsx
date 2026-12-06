import React from "react";

export function normalizeLearningText(value: string): string {
  return value
    .replace(/<\/?strong>/gi, "**")
    .replace(/<\/?b>/gi, "**")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\*{2,}([^*]+?)\*{2,}/g, "**$1**")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function renderInlineText(text: string, keyPrefix: string): React.ReactNode[] {
  const normalized = normalizeLearningText(text);
  const parts = normalized.split(/(\*\*[^*]+\*\*)/g);

  return parts.filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${keyPrefix}-bold-${index}`}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={`${keyPrefix}-text-${index}`}>{part}</React.Fragment>;
  });
}

export function LearningRichText({ content, className = "" }: { content: string; className?: string }) {
  const lines = normalizeLearningText(content).replace(/\r/g, "").split("\n");
  const textClassName = "text-[15px] leading-7 text-slate-800 sm:text-base";

  return (
    <div className={className}>
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={`line-${index}`} className="h-3" />;

        const heading = trimmed.match(/^#{1,3}\s+(.+)$/);
        if (heading) {
          return (
            <p key={`heading-${index}`} className={`${textClassName} mt-3 font-bold text-slate-950 first:mt-0`}>
              {renderInlineText(heading[1], `heading-${index}`)}
            </p>
          );
        }

        if (/^\d+[.)]\s+/.test(trimmed)) {
          return (
            <p key={`number-${index}`} className={`${textClassName} mt-1 first:mt-0`}>
              {renderInlineText(trimmed, `number-${index}`)}
            </p>
          );
        }

        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <p key={`bullet-${index}`} className={`${textClassName} relative mt-1 pl-5 before:absolute before:-ml-5 before:content-['•']`}>
              {renderInlineText(trimmed.replace(/^[-*•]\s+/, ""), `bullet-${index}`)}
            </p>
          );
        }

        return (
          <p key={`text-${index}`} className={`${textClassName} mt-1 first:mt-0`}>
            {renderInlineText(line, `text-${index}`)}
          </p>
        );
      })}
    </div>
  );
}
