"use client";

import { useRef, useState } from "react";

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
  const [initialHtml] = useState(() => ({
    __html: format === "html" ? content : markdownToEditorHtml(content),
  }));

  const handleBold = () => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    const selection = window.getSelection();
    const selectionIsInsideEditor = Boolean(
      selection?.anchorNode && editor.contains(selection.anchorNode)
    );

    if (!selectionIsInsideEditor || selection?.isCollapsed) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }

    document.execCommand("bold");
    onChange(editor.innerHTML);
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
          Detailed Explanation &amp; Theory Notes
        </label>
        <button
          type="button"
          onClick={handleBold}
          onMouseDown={(event) => event.preventDefault()}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-black text-slate-800 hover:border-blue-500 hover:text-blue-700"
          title="Bold selected text, or the entire explanation when nothing is selected"
        >
          B
        </button>
      </div>
      <span className="mt-1 block text-[11px] text-slate-500">
        Select text to bold that section, or leave nothing selected to bold the entire explanation. Markdown-style headings and bullets are supported.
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