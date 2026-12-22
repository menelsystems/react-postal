const timeoutMs = 10_000;

const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

export type Loaded = { readonly bytes: Uint8Array } | { readonly reason: string };

export const loadBytes = async (src: string | URL): Promise<Loaded> => {
  let url: URL;

  try {
    url = new URL(src);
  } catch {
    return {
      reason:
        'It is not a full URL. For a file on disk, use new URL("./file", import.meta.url).href.',
    };
  }

  try {
    if (url.protocol === "file:") {
      const { readFile } = await import("node:fs/promises");

      return { bytes: new Uint8Array(await readFile(url)) };
    }

    if (!["https:", "http:", "data:"].includes(url.protocol)) {
      return { reason: `${url.protocol} URLs are not supported.` };
    }

    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });

    if (!response.ok) return { reason: `The server answered ${response.status}.` };

    return { bytes: new Uint8Array(await response.arrayBuffer()) };
  } catch (cause) {
    return { reason: messageOf(cause) };
  }
};

export const isPrintableImage = (bytes: Uint8Array) => {
  const start = String.fromCharCode(...bytes.subarray(0, 12));

  if (start.startsWith("\u0089PNG\r\n\u001A\n") || start.startsWith("ÿØÿ")) return true;

  if (start.startsWith("RIFF") && start.endsWith("WEBP")) return true;

  return /<svg[\s>]/.test(new TextDecoder().decode(bytes.subarray(0, 4096)));
};
