/** Reads a form field that may be an array, a JSON array string, or missing. Anything else becomes []. */
export function parseArrayField(value: unknown): string[] {
    if (Array.isArray(value)) return value;
    if (typeof value !== 'string' || !value.trim()) return [];
    try {
        const parsed: unknown = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}
