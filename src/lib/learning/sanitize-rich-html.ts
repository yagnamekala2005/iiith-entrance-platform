import "server-only";

import sanitizeHtml, { type IOptions } from "sanitize-html";

const colorValue = /^(#[\da-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([\d.,%\s]+\)|[a-z]{1,24})$/i;
const sizeValue = /^-?\d+(?:\.\d+)?(?:px|pt|pc|em|rem|%)$/i;
const spacingValue = /^(?:auto|0|-?\d+(?:\.\d+)?(?:px|pt|pc|em|rem|%))$/i;
const borderValue = /^(?:none|0|\d+(?:\.\d+)?(?:px|pt|pc|em|rem)\s+(?:none|solid|dashed|dotted|double)\s+(?:#[\da-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([\d.,%\s]+\)|[a-z]{1,24}))$/i;

const learningHtmlOptions: IOptions = {
  allowedTags: [
    "a", "address", "article", "blockquote", "br", "caption", "code", "dd", "div", "dl", "dt",
    "em", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "li", "mark", "ol", "p", "pre",
    "s", "small", "span", "strike", "strong", "sub", "sup", "table", "tbody", "td", "tfoot",
    "th", "thead", "tr", "u", "ul",
  ],
  allowedAttributes: {
    "*": ["style"],
    "a": ["href"],
    "table": ["border", "cellpadding", "cellspacing", "width", "height"],
    "td": ["colspan", "rowspan", "width", "height"],
    "th": ["colspan", "rowspan", "width", "height"],
  },
  allowedStyles: {
    "*": {
      "background-color": [colorValue],
      "border": [borderValue],
      "border-bottom": [borderValue],
      "border-left": [borderValue],
      "border-right": [borderValue],
      "border-top": [borderValue],
      "border-collapse": [/^(?:collapse|separate)$/i],
      "border-spacing": [sizeValue],
      "color": [colorValue],
      "font-family": [/^[a-z\d ,"'_-]+$/i],
      "font-size": [sizeValue],
      "font-style": [/^(?:italic|oblique|normal)$/i],
      "font-weight": [/^(?:bold|bolder|lighter|normal|[1-9]00)$/i],
      "line-height": [/^(?:normal|\d+(?:\.\d+)?(?:px|pt|em|rem|%))$/i],
      "margin": [spacingValue],
      "margin-bottom": [spacingValue],
      "margin-left": [spacingValue],
      "margin-right": [spacingValue],
      "margin-top": [spacingValue],
      "height": [sizeValue],
      "list-style-type": [/^(?:none|disc|circle|square|decimal|lower-alpha|upper-alpha|lower-roman|upper-roman)$/i],
      "max-height": [sizeValue],
      "max-width": [sizeValue],
      "padding-left": [spacingValue],
      "padding-right": [spacingValue],
      "text-align": [/^(?:left|right|center|justify|start|end)$/i],
      "text-decoration": [/^(?:none|underline|overline|line-through)$/i],
      "text-indent": [spacingValue],
      "vertical-align": [/^(?:baseline|sub|super|top|middle|bottom|text-top|text-bottom)$/i],
      "white-space": [/^(?:normal|nowrap|pre|pre-wrap|pre-line|break-spaces)$/i],
      "width": [sizeValue],
    },
  },
};

export function sanitizeLearningHtml(html: string): string {
  return sanitizeHtml(html, learningHtmlOptions);
}

export function sanitizeTopicDescription(description: string | null): string | null {
  if (!description) return description;

  try {
    const parsed: unknown = JSON.parse(description);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return description;

    const content = parsed as Record<string, unknown>;
    if (content.explanation_format !== "html" || typeof content.explanation !== "string") {
      return description;
    }

    return JSON.stringify({
      ...content,
      explanation: sanitizeLearningHtml(content.explanation),
    });
  } catch {
    return description;
  }
}
