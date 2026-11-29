/**
 * Sanitização leve de HTML para conteúdo rico gerado pelo editor Tiptap.
 * Remove scripts, iframes, handlers inline (on*) e URLs javascript:/data:
 * preservando apenas a estrutura semântica de documento (títulos, parágrafos,
 * listas, checklists, citações e formatação).
 */
export function sanitizeRichHtml(input: string | null | undefined): string {
  if (!input) return "";

  let html = input
    // Remove blocos perigosos completos
    .replace(/<(script|style|iframe|object|embed|form|meta|link)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed|form|meta|link)\b[^>]*\/?>/gi, "")
    // Remove event handlers (onclick=, onerror=, onload=, etc.)
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    // Neutraliza href/src com javascript:, vbscript:, data:
    .replace(
      /\s+(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data):[\s\S]*?\2/gi,
      ""
    );

  // Garante tamanho razoável por documento (500 KB)
  if (html.length > 500_000) {
    html = html.slice(0, 500_000);
  }

  return html;
}

export function stripHtmlToPreview(html: string | null | undefined, maxLen = 180): string {
  if (!html) return "";
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen).trimEnd()}...`;
}
