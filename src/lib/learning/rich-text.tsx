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
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let partIndex = 0;

  while (cursor < normalized.length) {
    const openingMarker = normalized.indexOf("**", cursor);
    if (openingMarker === -1) {
      parts.push(<React.Fragment key={`${keyPrefix}-text-${partIndex++}`}>{normalized.slice(cursor)}</React.Fragment>);
      break;
    }

    if (openingMarker > cursor) {
      parts.push(<React.Fragment key={`${keyPrefix}-text-${partIndex++}`}>{normalized.slice(cursor, openingMarker)}</React.Fragment>);
    }

    const closingMarker = normalized.indexOf("**", openingMarker + 2);
    const boldEnd = closingMarker === -1 ? normalized.length : closingMarker;
    parts.push(<strong key={`${keyPrefix}-bold-${partIndex++}`}>{normalized.slice(openingMarker + 2, boldEnd)}</strong>);
    cursor = closingMarker === -1 ? normalized.length : closingMarker + 2;
  }

  return parts;
}

export function LearningRichText({
  content,
  format = "markdown",
  className = "",
}: {
  content: string;
  format?: "html" | "markdown";
  className?: string;
}) {
  if (format === "html") {
    return (
      <div
        className={`whitespace-pre-wrap break-words text-sm leading-normal text-slate-900 ${className}`}
        dangerouslySetInnerHTML={{ __html: content }}
      />
    );
  }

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
