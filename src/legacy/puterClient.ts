/**
 * puterClient.ts
 *
 * Thin accessor for the puter global that is injected by @heyputer/puter.js.
 * We import the npm package (which polyfills `window.puter`) and re-export the
 * typed instance so every pipeline module gets a single, consistently-typed handle.
 *
 * The package sets up `window.puter` as a side-effect of importing it.
 */
import puterInstance from '@heyputer/puter.js';
import type { Puter } from '@heyputer/puter.js';

// The default export from the package IS the live puter instance.
// If for any reason it is undefined (e.g. SSR), fall back to window.puter.
const puter: Puter =
  (puterInstance as unknown as Puter) ??
  (typeof window !== 'undefined' ? (window as unknown as { puter: Puter }).puter : undefined!);

export default puter;

/**
 * Extract text content from a ChatResponse.
 * Puter's ChatResponse shape: { message: { content: string | ... } }
 * We handle the union carefully.
 */
export function extractChatText(resp: Awaited<ReturnType<typeof puter.ai.chat>>): string {
  // Narrow: non-streaming overloads return ChatResponse
  const r = resp as { message?: { content?: unknown }; choices?: { message?: { content?: unknown } }[] };
  if (r?.message?.content && typeof r.message.content === 'string') {
    return r.message.content;
  }
  // fallback: choices[0].message.content (OpenAI-compat shape)
  if (Array.isArray(r?.choices) && r.choices.length > 0) {
    const c = r.choices[0]?.message?.content;
    if (typeof c === 'string') return c;
  }
  return '';
}

/** Strip markdown code fences and trim. */
export function cleanJSON(raw: string): string {
  return raw.trim().replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();
}
