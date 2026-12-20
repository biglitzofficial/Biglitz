const TOKEN = "biglitz.token";
const ME = "biglitz.me";
const SCREENS = "biglitz.screens.v1";

function store(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Last Firebase ID token, if it is still valid for at least 15 seconds. */
export function readToken(): string | null {
  const raw = store()?.getItem(TOKEN);
  if (!raw) return null;
  try {
    const body = raw.split(".")[1];
    if (!body) return null;
    const payload = JSON.parse(atob(body.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    if (!payload.exp || payload.exp * 1000 < Date.now() + 15_000) return null;
    return raw;
  } catch {
    return null;
  }
}

export function saveToken(token: string): void {
  store()?.setItem(TOKEN, token);
}

export function clearToken(): void {
  store()?.removeItem(TOKEN);
}

export function readMe<T>(): T | null {
  const raw = store()?.getItem(ME);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveMe(me: unknown): void {
  store()?.setItem(ME, JSON.stringify(me));
}

export function clearMe(): void {
  store()?.removeItem(ME);
}

const memory = new Map<string, unknown>();

function hydrateScreens(): void {
  const raw = store()?.getItem(SCREENS);
  if (!raw) return;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) memory.set(k, v);
  } catch {
    store()?.removeItem(SCREENS);
  }
}
hydrateScreens();

let persistTimer = 0;
function persistScreens(): void {
  window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of memory) obj[k] = v;
    try {
      store()?.setItem(SCREENS, JSON.stringify(obj));
    } catch {
      /* quota: keep the in-memory copy */
    }
  }, 40);
}

/** Last screen payloads. Shown immediately, then refreshed. */
export const screenCache = {
  get(key: string): unknown {
    return memory.get(key);
  },
  set(key: string, value: unknown): void {
    memory.set(key, value);
    persistScreens();
  },
  clear(): void {
    memory.clear();
    window.clearTimeout(persistTimer);
    store()?.removeItem(SCREENS);
  },
};
