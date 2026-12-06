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

function editorHtmlToMarkdown(editor: HTMLDivElement): string {
  const serializeNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
    if (!(node instanceof HTMLElement)) return "";

    const tagName = node.tagName.toLowerCase();
    if (tagName === "br") return "\n";

    const content = Array.from(node.childNodes, serializeNode).join("");
    if (tagName === "strong" || tagName === "b") return `**${content}**`;
    if (["div", "p", "li"].includes(tagName)) return `${content}\n`;
    return content;
  };

  return Array.from(editor.childNodes, serializeNode)
    .join("")
    .replace(/\u00a0/g, " ")
    .replace(/\n+$/, "");
}

function handlePlainTextPaste(event: React.ClipboardEvent<HTMLDivElement>) {
  event.preventDefault();
  const text = event.clipboardData.getData("text/plain");
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;

  const range = selection.getRangeAt(0);
  range.deleteContents();
  const textNode = document.createTextNode(text);
  range.insertNode(textNode);
  range.setStartAfter(textNode);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  event.currentTarget.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

export function LearningExplanationEditor({
  content,
  onChange,
}: {
  content: string;
  onChange: (content: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [initialHtml] = useState(() => ({ __html: markdownToEditorHtml(content) }));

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
    onChange(editorHtmlToMarkdown(editor));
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
        onPaste={handlePlainTextPaste}
        onInput={(event) => onChange(editorHtmlToMarkdown(event.currentTarget))}
        dangerouslySetInnerHTML={initialHtml}
        className="mt-1.5 min-h-56 w-full whitespace-pre-wrap break-words rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 empty:before:pointer-events-none empty:before:text-slate-400 empty:before:content-[attr(data-placeholder)]"
      />
    </div>
  );
}