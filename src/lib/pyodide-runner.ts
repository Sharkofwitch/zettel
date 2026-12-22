// Lazy-loads Pyodide from CDN in the browser and runs Python code.
// Pyodide ships no bundled types for this CDN load, so this is the
// minimal structural shape of the runtime surface actually used.
export interface PyodideInterface {
  setStdout: (options: { batched: (s: string) => void }) => void;
  setStderr: (options: { batched: (s: string) => void }) => void;
  runPythonAsync: (code: string) => Promise<unknown>;
}

declare global {
  interface Window {
    loadPyodide?: (opts?: { indexURL?: string }) => Promise<PyodideInterface>;
    __pyodidePromise?: Promise<PyodideInterface>;
  }
}

const PYODIDE_VERSION = "0.26.4";
const INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.dataset.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load Pyodide"));
    document.head.appendChild(s);
  });
}

export async function getPyodide(): Promise<PyodideInterface> {
  if (typeof window === "undefined") throw new Error("Pyodide is browser-only");
  if (window.__pyodidePromise) return window.__pyodidePromise;
  window.__pyodidePromise = (async () => {
    await loadScript(`${INDEX_URL}pyodide.js`);
    const pyodide = await window.loadPyodide!({ indexURL: INDEX_URL });
    return pyodide;
  })();
  return window.__pyodidePromise;
}

export async function runPython(
  code: string,
): Promise<{ stdout: string; result: string; error?: string }> {
  try {
    const pyodide = await getPyodide();
    let stdout = "";
    pyodide.setStdout({
      batched: (s: string) => {
        stdout += s + "\n";
      },
    });
    pyodide.setStderr({
      batched: (s: string) => {
        stdout += s + "\n";
      },
    });
    const result = await pyodide.runPythonAsync(code);
    return { stdout, result: result === undefined || result === null ? "" : String(result) };
  } catch (e) {
    const message =
      e !== null && typeof e === "object" && "message" in e
        ? (e as { message: unknown }).message
        : undefined;
    return { stdout: "", result: "", error: (message ?? String(e)) as string };
  }
}
