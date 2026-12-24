/** Lowercase hex SHA-256 of a UTF-8 string (Web Crypto; available in WKWebView and Node ≥ 20). */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** notes.content_hash (PRODUCT F4 §3): sha256(title + "\n" + body_md). */
export function noteContentHash(title: string, bodyMd: string): Promise<string> {
  return sha256Hex(`${title}\n${bodyMd}`);
}
