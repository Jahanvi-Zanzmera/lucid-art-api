/** Reads a required environment variable, failing fast at startup when it is missing. */
export function requireEnv(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`${name} must be configured in environment variables`);
    }
    return value;
}

export const isProduction = (): boolean => process.env.NODE_ENV === 'production';
