// Real-time collaborative editing — multi-layer transport for reliability.
//
// We layer THREE independent sync mechanisms so that at least one always works:
//   1. BroadcastChannel  — instant same-browser tab sync (no network needed).
//   2. y-websocket       — reliable cross-device sync via a public hub
//                          (wss://demos.yjs.dev/ws). Works through restrictive
//                          NATs where WebRTC fails.
//   3. y-webrtc          — peer-to-peer mesh once both peers are discovered;
//                          lower latency once connected, but needs a working
//                          STUN/TURN path.
//
// Yjs reconciles edits from all transports into the same CRDT, so duplicates
// are harmless. If any single transport drops, the others keep the doc in sync.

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
  transport: { broadcast: boolean; webrtc: boolean; websocket: boolean };
  remotes: RemotePeer[];
  me: { name: string; color: string };
};

const COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#ec4899", "#14b8a6", "#f97316"];
const NAMES = ["Otter", "Falcon", "Lynx", "Heron", "Marten", "Wren", "Vixen", "Bison", "Crane", "Tern"];
function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }

const SIGNALING = [
  "wss://signaling.yjs.dev",
  "wss://y-webrtc-signaling-eu.fly.dev",
  "wss://y-webrtc-signaling-us.fly.dev",
];

// Public Yjs websocket hub (run by the Yjs team for demos & light use).
const WS_URL = "wss://demos.yjs.dev/ws";

export function useCollab(text: string, setText: (v: string) => void) {
  const meRef = useRef<{ name: string; color: string }>({ name: pick(NAMES), color: pick(COLORS) });
  const [state, setState] = useState<CollabState>({
    enabled: false,
    room: null,
    peers: 0,
    status: "off",
    transport: { broadcast: false, webrtc: false, websocket: false },
    remotes: [],
    me: meRef.current,
  });

  const docRef = useRef<any>(null);
  const rtcProviderRef = useRef<any>(null);
  const wsProviderRef = useRef<any>(null);
  const awarenessRef = useRef<any>(null);
  const yTextRef = useRef<any>(null);
  const applyingRemote = useRef(false);
  const textRef = useRef(text);
  useEffect(() => { textRef.current = text; }, [text]);

  // Push local edits into the shared Y.Text.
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
    awarenessRef.current?.setLocalStateField("cursor", { anchor, head });
  };

  const setName = (name: string) => {
    meRef.current = { ...meRef.current, name };
    setState((s) => ({ ...s, me: meRef.current }));
    awarenessRef.current?.setLocalStateField("user", meRef.current);
  };

  const start = async (roomName?: string): Promise<string> => {
    if (rtcProviderRef.current || wsProviderRef.current) return state.room ?? "";
    const room = roomName || `zet-${Math.random().toString(36).slice(2, 10)}`;
    const roomKey = `zet.tel:${room}`;

    const [{ Doc }, rtcMod, wsMod, awMod] = await Promise.all([
      import("yjs"),
      import("y-webrtc"),
      import("y-websocket"),
      import("y-protocols/awareness"),
    ]);

    const ydoc = new Doc();
    const yText = ydoc.getText("doc");
    const awareness = new awMod.Awareness(ydoc);
    awareness.setLocalStateField("user", meRef.current);

    // --- WebSocket (cross-device backbone) ---
    const wsProvider = new wsMod.WebsocketProvider(WS_URL, roomKey, ydoc, {
      awareness,
      connect: true,
    } as any);

    // --- WebRTC mesh (low-latency once peers discover each other) ---
    const rtcProvider = new rtcMod.WebrtcProvider(roomKey, ydoc, {
      awareness,
      signaling: SIGNALING,
      maxConns: 20,
      filterBcConns: false,
    } as any);

    docRef.current = ydoc;
    rtcProviderRef.current = rtcProvider;
    wsProviderRef.current = wsProvider;
    awarenessRef.current = awareness;
    yTextRef.current = yText;

    // Seed local content into the empty doc only after we've had a chance
    // to sync from peers — otherwise we'd clobber an existing room.
    let seeded = false;
    let synced = false;
    const seedIfEmpty = () => {
      if (seeded) return;
      seeded = true;
      if (yText.length === 0 && textRef.current) {
        ydoc.transact(() => { yText.insert(0, textRef.current); }, "local-seed");
      } else if (yText.length > 0) {
        // Adopt the remote state into the editor.
        const v = yText.toString();
        if (v !== textRef.current) {
          applyingRemote.current = true;
          setText(v);
          queueMicrotask(() => { applyingRemote.current = false; });
        }
      }
    };

    yText.observe((_ev: any, tr: any) => {
      if (tr?.origin === "local" || tr?.origin === "local-seed") return;
      applyingRemote.current = true;
      const v = yText.toString();
      if (v !== textRef.current) setText(v);
      queueMicrotask(() => { applyingRemote.current = false; });
    });

    const refresh = () => {
      const aw = awarenessRef.current;
      const rtc = rtcProviderRef.current;
      const ws = wsProviderRef.current;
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
          anchor: cur.anchor ?? 0,
          head: cur.head ?? 0,
        });
      });

      const bcConnected = !!rtc?.bcconnected;
      const wsConnected = ws?.wsconnected === true;
      const wrtcConnected = !!rtc?.connected && remotes.length > 0;

      setState((s) => ({
        ...s,
        peers: states.size,
        remotes,
        status: wsConnected || bcConnected || wrtcConnected ? "connected" : "connecting",
        transport: { broadcast: bcConnected, webrtc: wrtcConnected, websocket: wsConnected },
      }));
    };

    awareness.on("change", refresh);
    awareness.on("update", refresh);

    rtcProvider.on("peers", () => { if (synced) seedIfEmpty(); refresh(); });
    rtcProvider.on("synced", () => { synced = true; seedIfEmpty(); refresh(); });
    rtcProvider.on("status", refresh);

    wsProvider.on("status", refresh);
    wsProvider.on("sync", (isSynced: boolean) => {
      if (isSynced) { synced = true; seedIfEmpty(); refresh(); }
    });

    setState({
      enabled: true, room, peers: 1, status: "connecting",
      transport: { broadcast: false, webrtc: false, websocket: false },
      remotes: [], me: meRef.current,
    });

    // Belt + suspenders — seed after a grace period in case no sync event fires.
    setTimeout(() => { seedIfEmpty(); refresh(); }, 1800);

    return room;
  };

  const stop = () => {
    try { rtcProviderRef.current?.destroy(); } catch {}
    try { wsProviderRef.current?.destroy(); } catch {}
    try { awarenessRef.current?.destroy(); } catch {}
    try { docRef.current?.destroy(); } catch {}
    rtcProviderRef.current = null;
    wsProviderRef.current = null;
    awarenessRef.current = null;
    docRef.current = null;
    yTextRef.current = null;
    setState({
      enabled: false, room: null, peers: 0, status: "off",
      transport: { broadcast: false, webrtc: false, websocket: false },
      remotes: [], me: meRef.current,
    });
  };

  useEffect(() => () => stop(), []);

  return { state, start, stop, updateSelection, setName };
}
