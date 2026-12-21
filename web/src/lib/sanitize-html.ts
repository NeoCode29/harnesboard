/**
 * Sanitizes static HTML & CSS for UI Studio Sandbox (SECURITY.md §5).
 * Strips dangerous embedded/scriptable tags, inline event handlers, and unsafe URLs.
 */
export function sanitizeHtmlContent(rawHtml: string): string {
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<script\b[^>]*\/?>/gi, "")
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, "")
    .replace(/<iframe\b[^>]*\/?>/gi, "")
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, "")
    .replace(/<object\b[^>]*\/?>/gi, "")
    .replace(/<embed\b[^>]*\/?>/gi, "")
    .replace(/<applet\b[^<]*(?:(?!<\/applet>)<[^<]*)*<\/applet>/gi, "")
    .replace(/<applet\b[^>]*\/?>/gi, "")
    .replace(/<\/?(base|meta|link)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\ssrcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /(href|src|action|formaction|xlink:href)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html):[^"']*\2/gi,
      '$1=$2#$2'
    )
    .replace(/(?:javascript|vbscript)\s*:/gi, "")
    .replace(/data\s*:\s*text\/html/gi, "");
}

export function sanitizeCssContent(rawCss: string): string {
  return rawCss
    .replace(/@import\b[^;]*;?/gi, "")
    .replace(/(?:javascript|vbscript)\s*:/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/-moz-binding\s*:/gi, "");
}

export function buildSandboxedSrcDoc(
  htmlContent: string,
  cssContent = ""
): string {
  const safeHtml = sanitizeHtmlContent(htmlContent);
  const safeCss = sanitizeCssContent(cssContent);

  if (!safeCss.trim()) {
    return safeHtml;
  }

  const styleTag = `<style>\n${safeCss}\n</style>`;
  if (/<\/head>/i.test(safeHtml)) {
    return safeHtml.replace(/<\/head>/i, `${styleTag}\n</head>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8" />${styleTag}</head><body>${safeHtml}</body></html>`;
}
