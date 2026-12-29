import axios from 'axios';
import dns from 'dns';
import http from 'http';
import https from 'https';
import net from 'net';

/** Private, loopback, link-local (cloud metadata) and reserved ranges the server must never fetch from. */
const blockedAddresses = new net.BlockList();
const BLOCKED_IPV4: Array<[string, number]> = [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
];
const BLOCKED_IPV6: Array<[string, number]> = [
    ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
];
BLOCKED_IPV4.forEach(([range, prefix]) => blockedAddresses.addSubnet(range, prefix, 'ipv4'));
BLOCKED_IPV6.forEach(([range, prefix]) => blockedAddresses.addSubnet(range, prefix, 'ipv6'));

export function isBlockedAddress(address: string): boolean {
    const mappedIpv4 = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
    if (mappedIpv4) return isBlockedAddress(mappedIpv4);
    const family = net.isIP(address);
    if (family === 0) return true;
    return blockedAddresses.check(address, family === 6 ? 'ipv6' : 'ipv4');
}

/** Rejects non-HTTP URLs and literal internal IP addresses. Hostnames are checked when they resolve. */
export function assertPublicUrl(rawUrl: string): void {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new Error('Only http and https URLs are allowed');
    }
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && isBlockedAddress(host)) {
        throw new Error('URL points to a disallowed address');
    }
}

/** DNS lookup used by the socket itself, so redirects and DNS rebinding are covered too. */
const publicOnlyLookup: net.LookupFunction = (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error, '', 0);
        const blocked = addresses.length === 0 || addresses.some(entry => isBlockedAddress(entry.address));
        if (blocked) return callback(new Error('URL points to a disallowed address'), '', 0);
        if (options.all) return callback(null, addresses);
        return callback(null, addresses[0].address, addresses[0].family);
    });
};

interface DownloadOptions {
    maxBytes: number;
    timeoutMs: number;
}

/** Downloads a user-supplied URL without letting it reach internal services (SSRF). */
export async function downloadPublicUrl(url: string, { maxBytes, timeoutMs }: DownloadOptions): Promise<Buffer> {
    assertPublicUrl(url);
    const response = await axios.get<ArrayBuffer>(url, {
        responseType: 'arraybuffer',
        maxContentLength: maxBytes,
        timeout: timeoutMs,
        maxRedirects: 3,
        proxy: false,
        beforeRedirect: options => assertPublicUrl(options.href),
        httpAgent: new http.Agent({ lookup: publicOnlyLookup }),
        httpsAgent: new https.Agent({ lookup: publicOnlyLookup }),
    });
    return Buffer.from(response.data);
}
