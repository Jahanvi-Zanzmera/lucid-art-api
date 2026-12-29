const HTML_ESCAPES: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
};

/** Escapes user-supplied text before it is placed in an HTML email. */
export function escapeHtml(value: unknown): string {
    return String(value ?? '').replace(/[&<>"']/g, char => HTML_ESCAPES[char]);
}
