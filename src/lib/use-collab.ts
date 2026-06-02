// Real-time collaborative editing for the Zettel page.
//
// Reliability-first design:
//   1. BroadcastChannel — instant sync between tabs/windows in the SAME browser.
//      This always works (no network, no servers) and makes "open in another
//      tab" demos behave correctly even when the network path is flaky.
//   2. y-webrtc — peer-to-peer sync between browsers across devices. Uses the
//      public Yjs signaling servers as the rendezvous, then traffic flows
//      directly between peers via WebRTC.
//
// We intentionally do NOT depend on the y-websocket public demo server here:
// it has been unreliable / offline for extended periods, and falling back to
// it created the impression that collab was "broken" even when WebRTC was
// happily syncing peers in the background.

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
  peers: number;            // total participants including self
  status: "off" | "connecting" | "connected";
  transport: { broadcast: boolean; webrtc: boolean };
  remotes: RemotePeer[];
  me: { name: string; color: string };
};

const COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#ec4899", "#14b8a6", "#f97316"];
const NAMES = ["Otter", "Falcon", "Lynx", "Heron", "Marten", "Wren", "Vixen", "Bison", "Crane", "Tern"];
function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }

// Signaling servers. The first two are the long-standing Yjs defaults;
// fly.dev mirrors are kept as cheap redundancy. y-webrtc tries all of them
// in parallel — it only needs ONE to discover peers.
const SIGNALING = [
  "wss://signaling.yjs.dev",
  "wss://y-webrtc-signaling-eu.fly.dev",
  "wss://y-webrtc-signaling-us.fly.dev",
];

export function useCollab(text: string, setText: (v: string) => void) {
  const meRef = useRef<{ name: string; color: string }>({ name: pick(NAMES), color: pick(COLORS) });
  const [state, setState] = useState<CollabState>({
    enabled: false,
    room: null,
    peers: 0,
    status: "off",
    transport: { broadcast: false, webrtc: false },
    remotes: [],
    me: meRef.current,
  });

  const docRef = useRef<any>(null);
  const rtcProviderRef = useRef<any>(null);
  const awarenessRef = useRef<any>(null);
  const yTextRef = useRef<any>(null);
  const applyingRemote = useRef(false);
  const textRef = useRef(text);
  useEffect(() => { textRef.current = text; }, [text]);

  // Push local edits into the shared Y.Text (skip echoes from remote applies).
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
    if (rtcProviderRef.current) return state.room ?? "";
    const room = roomName || `zet-${Math.random().toString(36).slice(2, 10)}`;
    const roomKey = `zet.tel:${room}`;

    const [{ Doc }, rtcMod, awMod] = await Promise.all([
      import("yjs"),
      import("y-webrtc"),
      import("y-protocols/awareness"),
    ]);

    const ydoc = new Doc();
    const yText = ydoc.getText("doc");
    const awareness = new awMod.Awareness(ydoc);
    awareness.setLocalStateField("user", meRef.current);

    // y-webrtc auto-attaches a BroadcastChannel for same-origin tabs, AND
    // a WebRTC mesh via the signaling servers below.
    const rtcProvider = new rtcMod.WebrtcProvider(roomKey, ydoc, {
      awareness,
      signaling: SIGNALING,
      maxConns: 20,
      filterBcConns: true,
    } as any);

    docRef.current = ydoc;
    rtcProviderRef.current = rtcProvider;
    awarenessRef.current = awareness;
    yTextRef.current = yText;

    // Seed the doc the first time we discover we're alone in the room.
    let seeded = false;
    const seedIfEmpty = () => {
      if (seeded) return;
      if (yText.length === 0 && textRef.current) {
        ydoc.transact(() => { yText.insert(0, textRef.current); }, "local-seed");
      }
      seeded = true;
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
      if (!aw || !rtc) return;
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

      // Transport flags — BroadcastChannel is set on connect; WebRTC is "true"
      // once at least one signaling server is connected OR any peer is live.
      const bcConnected = !!rtc.bcconnected;
      const wrtcConnected =
        !!rtc.connected &&
        (Array.isArray(rtc.signalingConns)
          ? rtc.signalingConns.some((c: any) => c.connected)
          : true);
      const anyPeer = remotes.length > 0;

      setState((s) => ({
        ...s,
        peers: states.size,
        remotes,
        status: bcConnected || wrtcConnected || anyPeer ? "connected" : "connecting",
        transport: { broadcast: bcConnected, webrtc: wrtcConnected || anyPeer },
      }));
    };

    awareness.on("change", refresh);
    rtcProvider.on("peers", () => { seedIfEmpty(); refresh(); });
    rtcProvider.on("synced", () => { seedIfEmpty(); refresh(); });
    rtcProvider.on("status", () => { refresh(); });

    setState({
      enabled: true, room, peers: 1, status: "connecting",
      transport: { broadcast: false, webrtc: false }, remotes: [], me: meRef.current,
    });

    // Even if no peer ever joins, seed locally after a short grace period so
    // the shared doc reflects the user's current text the moment somebody
    // does connect.
    setTimeout(() => { seedIfEmpty(); refresh(); }, 1200);

    return room;
  };

  const stop = () => {
    try { rtcProviderRef.current?.destroy(); } catch {}
    try { awarenessRef.current?.destroy(); } catch {}
    try { docRef.current?.destroy(); } catch {}
    rtcProviderRef.current = null;
    awarenessRef.current = null;
    docRef.current = null;
    yTextRef.current = null;
    setState({
      enabled: false, room: null, peers: 0, status: "off",
      transport: { broadcast: false, webrtc: false }, remotes: [], me: meRef.current,
    });
  };

  useEffect(() => () => stop(), []);

  return { state, start, stop, updateSelection, setName };
}
