// Real-time collaborative text sync via Yjs.
// Uses y-websocket (public demo server) as primary transport and y-webrtc as
// a peer-to-peer fallback. Both are best-effort; neither requires a backend
// in this project.
import { useEffect, useRef, useState } from "react";

export type RemotePeer = {
  clientId: number;
  name: string;
  color: string;
  anchor: number;
  head: number;
};

export type CollabState = {
  enabled: boolean;
  room: string | null;
  peers: number;
  status: "off" | "connecting" | "connected";
  remotes: RemotePeer[];
  me: { name: string; color: string };
};

const COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#ec4899", "#14b8a6", "#f97316"];
const NAMES = ["Otter", "Falcon", "Lynx", "Heron", "Marten", "Wren", "Vixen", "Bison", "Crane", "Tern"];
function randName() { return NAMES[Math.floor(Math.random() * NAMES.length)]; }
function randColor() { return COLORS[Math.floor(Math.random() * COLORS.length)]; }

export function useCollab(text: string, setText: (v: string) => void) {
  const meRef = useRef<{ name: string; color: string }>({ name: randName(), color: randColor() });
  const [state, setState] = useState<CollabState>({
    enabled: false, room: null, peers: 0, status: "off", remotes: [], me: meRef.current,
  });
  const docRef = useRef<any>(null);
  const wsProviderRef = useRef<any>(null);
  const rtcProviderRef = useRef<any>(null);
  const awarenessRef = useRef<any>(null);
  const yTextRef = useRef<any>(null);
  const applyingRemote = useRef(false);
  const textRef = useRef(text);
  useEffect(() => { textRef.current = text; }, [text]);

  // Push local edits into yText (skip when the change came from a remote peer)
  useEffect(() => {
    const yText = yTextRef.current;
    if (!yText) return;
    if (applyingRemote.current) return;
    if (yText.toString() === text) return;
    docRef.current?.transact(() => {
      yText.delete(0, yText.length);
      yText.insert(0, text);
    }, "local");
  }, [text]);

  const updateSelection = (anchor: number, head: number) => {
    const aw = awarenessRef.current;
    if (!aw) return;
    aw.setLocalStateField("cursor", { anchor, head });
  };

  const setName = (name: string) => {
    meRef.current = { ...meRef.current, name };
    setState((s) => ({ ...s, me: meRef.current }));
    const aw = awarenessRef.current;
    if (aw) aw.setLocalStateField("user", meRef.current);
  };

  const start = async (roomName?: string): Promise<string> => {
    if (wsProviderRef.current || rtcProviderRef.current) return state.room ?? "";
    const room = roomName || `zet-${Math.random().toString(36).slice(2, 10)}`;
    const roomKey = `zet.tel:${room}`;

    const [{ Doc }, wsMod, rtcMod, awMod] = await Promise.all([
      import("yjs"),
      import("y-websocket"),
      import("y-webrtc"),
      import("y-protocols/awareness"),
    ]);
    const ydoc = new Doc();
    const yText = ydoc.getText("doc");
    const awareness = new awMod.Awareness(ydoc);

    // y-webrtc as primary (peer-to-peer, no central server required).
    let rtcProvider: any = null;
    try {
      rtcProvider = new rtcMod.WebrtcProvider(roomKey, ydoc, {
        awareness,
        signaling: [
          "wss://y-webrtc-signaling-eu.herokuapp.com",
          "wss://signaling.yjs.dev",
          "wss://y-webrtc-eu.fly.dev",
        ],
      } as any);
    } catch {}

    // y-websocket against the public demo server as an additional channel.
    let wsProvider: any = null;
    try {
      wsProvider = new wsMod.WebsocketProvider("wss://demos.yjs.dev/ws", roomKey, ydoc, {
        awareness,
        connect: true,
      } as any);
    } catch {}

    docRef.current = ydoc;
    wsProviderRef.current = wsProvider;
    rtcProviderRef.current = rtcProvider;
    awarenessRef.current = awareness;
    yTextRef.current = yText;

    awareness.setLocalStateField("user", meRef.current);

    // Seed the doc with the current local text once we know we're the first.
    const seedIfEmpty = () => {
      if (yText.length === 0 && textRef.current) {
        ydoc.transact(() => { yText.insert(0, textRef.current); }, "local-seed");
      }
    };

    yText.observe((_ev: any, tr: any) => {
      // ignore our own local transactions (origin === "local" or "local-seed")
      if (tr?.origin === "local" || tr?.origin === "local-seed") return;
      applyingRemote.current = true;
      const v = yText.toString();
      if (v !== textRef.current) setText(v);
      queueMicrotask(() => { applyingRemote.current = false; });
    });

    const update = () => {
      const aw = awarenessRef.current;
      if (!aw) return;
      const states = aw.getStates();
      const myId = aw.clientID;
      const remotes: RemotePeer[] = [];
      states.forEach((st: any, id: number) => {
        if (id === myId) return;
        const user = st.user ?? {};
        const cur = st.cursor ?? { anchor: 0, head: 0 };
        remotes.push({
          clientId: id,
          name: user.name ?? "guest",
          color: user.color ?? "#888",
          anchor: cur.anchor,
          head: cur.head,
        });
      });
      const connected = !!(wsProvider?.wsconnected || rtcProvider?.connected);
      setState((s) => ({
        ...s,
        peers: states.size,
        remotes,
        status: connected ? "connected" : "connecting",
      }));
    };
    awareness.on("change", update);
    wsProvider?.on?.("status", (e: any) => {
      if (e?.status === "connected") seedIfEmpty();
      update();
    });
    wsProvider?.on?.("sync", () => { seedIfEmpty(); update(); });
    rtcProvider?.on?.("synced", () => { seedIfEmpty(); update(); });
    rtcProvider?.on?.("peers", () => { update(); });

    setState({ enabled: true, room, peers: 1, status: "connecting", remotes: [], me: meRef.current });

    // If nothing connects in 1.5s, still seed (so single-user sessions show their text)
    setTimeout(seedIfEmpty, 1500);

    return room;
  };

  const stop = () => {
    try { wsProviderRef.current?.destroy(); } catch {}
    try { rtcProviderRef.current?.destroy(); } catch {}
    try { awarenessRef.current?.destroy(); } catch {}
    try { docRef.current?.destroy(); } catch {}
    wsProviderRef.current = null;
    rtcProviderRef.current = null;
    awarenessRef.current = null;
    docRef.current = null;
    yTextRef.current = null;
    setState({ enabled: false, room: null, peers: 0, status: "off", remotes: [], me: meRef.current });
  };

  useEffect(() => () => stop(), []);

  return { state, start, stop, updateSelection, setName };
}
