import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

export interface ApiResponse {
    status: number;
    headers: Headers;
    body: any;
}

interface RequestOptions {
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
}

export interface TestApi {
    request: (method: string, path: string, options?: RequestOptions) => Promise<ApiResponse>;
    close: () => Promise<void>;
}

/** Starts the real Express app on a free port. */
export async function startApi(): Promise<TestApi> {
    const { default: app } = await import('../../src/app');
    const server: Server = await new Promise(resolve => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    return {
        async request(method, path, { token, body, headers = {} } = {}) {
            const response = await fetch(baseUrl + path, {
                method,
                headers: {
                    ...(body !== undefined && { 'Content-Type': 'application/json' }),
                    ...(token && { Authorization: `Bearer ${token}` }),
                    ...headers,
                },
                body: body === undefined ? undefined : JSON.stringify(body),
            });
            const text = await response.text();
            let parsed: unknown = text;
            try { parsed = JSON.parse(text); } catch { /* not JSON */ }
            return { status: response.status, headers: response.headers, body: parsed };
        },
        close: () => new Promise((resolve, reject) => {
            server.closeAllConnections();
            server.close(error => (error ? reject(error) : resolve()));
        }),
    };
}
