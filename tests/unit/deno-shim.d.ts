// Minimal Deno typing so Edge Function helpers can be unit-tested in Node.
declare const Deno: { env: { get(name: string): string | undefined } }
