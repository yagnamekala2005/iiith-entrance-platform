"use client";

import { useEffect, useRef, useState } from "react";

function markdownToEditorHtml(markdown: string): string {
  return markdown
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r\n?/g, "\n")
    .replace(/\*{2,}([^*]+?)\*{2,}/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br>");
}

const allowedClipboardTags = new Set([
  "a", "b", "blockquote", "br", "caption", "code", "dd", "div", "dl", "dt", "em", "h1", "h2",
  "h3", "h4", "h5", "h6", "i", "li", "mark", "ol", "p", "pre", "s", "small", "span", "strike",
  "strong", "sub", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "u", "ul",
]);

const allowedClipboardStyles = [
  "background-color", "color", "font-family", "font-size", "font-style", "font-weight", "line-height",
  "border", "border-bottom", "border-collapse", "border-left", "border-right", "border-spacing", "border-top",
  "height", "list-style-type", "margin", "margin-bottom", "margin-left", "margin-right", "margin-top",
  "max-height", "max-width", "padding-left", "padding-right", "text-align", "text-decoration", "text-indent",
  "vertical-align", "white-space", "width",
];

const fontSizeSteps = [12, 14, 16, 18, 24, 32, 48];
const legacyFontSizes = [10, 13, 16, 18, 24, 32, 48];

function normalizeLegacyFontTags(editor: HTMLDivElement) {
  editor.querySelectorAll("font").forEach((font) => {
    const span = document.createElement("span");
    const color = font.getAttribute("color");
    const size = Number(font.getAttribute("size"));

    if (color && /^(#[\da-f]{3,8}|[a-z]{1,24})$/i.test(color)) {
      span.style.color = color;
    }
    if (size >= 1 && size <= legacyFontSizes.length) {
      span.style.fontSize = `${legacyFontSizes[size - 1]}px`;
    }

    while (font.firstChild) span.appendChild(font.firstChild);
    font.replaceWith(span);
  });
}

function sanitizeClipboardNode(node: Node): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue || "");
  if (!(node instanceof HTMLElement)) return null;

  const tagName = node.tagName.toLowerCase();
  if (["iframe", "object", "script", "style", "svg"].includes(tagName)) return null;

  const isFontTag = tagName === "font";
  const safeTag = allowedClipboardTags.has(tagName) ? tagName : isFontTag ? "span" : null;
  const safeElement = safeTag ? document.createElement(safeTag) : document.createDocumentFragment();

  if (safeElement instanceof HTMLElement) {
    for (const property of allowedClipboardStyles) {
      const value = node.style.getPropertyValue(property).trim();
      if (!value || /[<>;{}]/.test(value) || /\b(?:url|expression)\s*\(/i.test(value)) continue;
      safeElement.style.setProperty(property, value);
    }

    if (tagName === "a") {
      const href = node.getAttribute("href");
      if (href && /^(https?:|mailto:|tel:)/i.test(href)) safeElement.setAttribute("href", href);
    }

    if (["table", "td", "th"].includes(tagName)) {
      for (const attribute of ["border", "cellpadding", "cellspacing", "colspan", "rowspan", "width", "height"]) {
        const value = node.getAttribute(attribute);
        if (value && /^\d{1,4}$/.test(value)) safeElement.setAttribute(attribute, value);
      }
    }

    if (isFontTag) {
      const color = node.getAttribute("color");
      const face = node.getAttribute("face");
      const size = node.getAttribute("size");
      if (color && /^(#[\da-f]{3,8}|[a-z]{1,24})$/i.test(color)) safeElement.style.setProperty("color", color);
      if (face && /^[a-z\d ,"'_-]+$/i.test(face)) safeElement.style.setProperty("font-family", face);
      if (size && /^[1-7]$/.test(size)) safeElement.style.setProperty("font-size", `${8 + Number(size) * 2}px`);
    }
  }

  for (const child of Array.from(node.childNodes)) {
    const safeChild = sanitizeClipboardNode(child);
    if (safeChild) safeElement.appendChild(safeChild);
  }

  return safeElement;
}

function handleFormattedPaste(event: React.ClipboardEvent<HTMLDivElement>) {
  event.preventDefault();
  const html = event.clipboardData.getData("text/html");
  const text = event.clipboardData.getData("text/plain");
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;

  const range = selection.getRangeAt(0);
  range.deleteContents();

  let pastedContent: Node;
  if (html) {
    const parsedHtml = new DOMParser().parseFromString(html, "text/html");
    const fragment = document.createDocumentFragment();
    for (const child of Array.from(parsedHtml.body.childNodes)) {
      const safeChild = sanitizeClipboardNode(child);
      if (safeChild) fragment.appendChild(safeChild);
    }
    pastedContent = fragment.childNodes.length > 0 ? fragment : document.createTextNode(text);
  } else {
    pastedContent = document.createTextNode(text);
  }

  const lastNode = pastedContent.lastChild;
  range.insertNode(pastedContent);
  if (lastNode) range.setStartAfter(lastNode);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  event.currentTarget.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

export function LearningExplanationEditor({
  content,
  format,
  onChange,
}: {
  content: string;
  format: "html" | "markdown";
  onChange: (content: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedSelectionRef = useRef<Range | null>(null);
  const [textColor, setTextColor] = useState("#111827");
  const [initialHtml] = useState(() => ({
    __html: format === "html" ? content : markdownToEditorHtml(content),
  }));

  const rememberSelection = () => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (
      editor && selection?.rangeCount && !selection.isCollapsed && selection.anchorNode &&
      selection.focusNode && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode)
    ) {
      savedSelectionRef.current = selection.getRangeAt(0).cloneRange();
    }
  };

  useEffect(() => {
    document.addEventListener("selectionchange", rememberSelection);
    return () => document.removeEventListener("selectionchange", rememberSelection);
  });

  const restoreSelection = () => {
    const editor = editorRef.current;
    if (!editor) return null;

    const savedRange = savedSelectionRef.current;
    if (
      !savedRange || savedRange.collapsed || !editor.contains(savedRange.startContainer) ||
      !editor.contains(savedRange.endContainer)
    ) return null;

    editor.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (!selection) return null;
    selection.removeAllRanges();
    selection.addRange(savedRange);

    return selection;
  };

  const emitChange = () => {
    const editor = editorRef.current;
    if (editor) onChange(editor.innerHTML);
  };

  const handleBold = () => {
    if (!restoreSelection()) return;
    document.execCommand("bold");
    emitChange();
  };

  const handleFontSize = (direction: -1 | 1) => {
    const editor = editorRef.current;
    const selection = restoreSelection();
    if (!editor || !selection) return;

    const anchor = selection.anchorNode;
    const parent = anchor instanceof HTMLElement ? anchor : anchor?.parentElement;
    const currentSize = Number.parseFloat(window.getComputedStyle(parent || editor).fontSize);
    const currentStep = fontSizeSteps.reduce((closest, size, index) =>
      Math.abs(size - currentSize) < Math.abs(fontSizeSteps[closest] - currentSize) ? index : closest, 0);
    const nextStep = Math.max(0, Math.min(fontSizeSteps.length - 1, currentStep + direction));

    document.execCommand("fontSize", false, String(nextStep + 1));
    normalizeLegacyFontTags(editor);
    emitChange();
  };

  const handleTextColor = (color: string) => {
    const editor = editorRef.current;
    if (!editor || !restoreSelection()) return;

    document.execCommand("foreColor", false, color);
    normalizeLegacyFontTags(editor);
    setTextColor(color);
    emitChange();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
          Detailed Explanation &amp; Theory Notes
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleFontSize(-1)}
            onPointerDown={rememberSelection}
            onMouseDown={(event) => event.preventDefault()}
            className="h-8 w-8 rounded-md border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:border-blue-500 hover:text-blue-700"
            title="Decrease selected text size"
            aria-label="Decrease text size"
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => handleFontSize(1)}
            onPointerDown={rememberSelection}
            onMouseDown={(event) => event.preventDefault()}
            className="h-8 w-8 rounded-md border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:border-blue-500 hover:text-blue-700"
            title="Increase selected text size"
            aria-label="Increase text size"
          >
            A+
          </button>
          <button
            type="button"
            onClick={handleBold}
            onPointerDown={rememberSelection}
            onMouseDown={(event) => event.preventDefault()}
            className="h-8 w-8 rounded-md border border-slate-300 bg-white text-sm font-black text-slate-800 hover:border-blue-500 hover:text-blue-700"
            title="Bold selected text"
            aria-label="Bold text"
          >
            B
          </button>
          <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:border-blue-500" title="Change selected text color">
            <span>Color</span>
            <input
              type="color"
              value={textColor}
              onPointerDown={rememberSelection}
              onMouseDown={rememberSelection}
              onChange={(event) => handleTextColor(event.currentTarget.value)}
              aria-label="Text color"
              className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
        </div>
      </div>
      <span className="mt-1 block text-[11px] text-slate-500">
        Select text before using the formatting controls. Markdown-style headings and bullets are supported.
      </span>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label="Detailed explanation and theory notes"
        aria-multiline="true"
        data-placeholder="Enter detailed concept explanations, core theorems, step-by-step methodologies, and derivation notes..."
        onPaste={handleFormattedPaste}
        onInput={(event) => onChange(event.currentTarget.innerHTML)}
        dangerouslySetInnerHTML={initialHtml}
        className="mt-1.5 min-h-56 w-full whitespace-pre-wrap break-words rounded-xl border border-slate-300 bg-white p-3.5 text-sm leading-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 empty:before:pointer-events-none empty:before:text-slate-400 empty:before:content-[attr(data-placeholder)]"
      />
    </div>
  );
}