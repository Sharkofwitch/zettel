// Peer-to-peer collaborative text sync via Yjs + y-webrtc.
// No backend required — uses public WebRTC signaling.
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
  const providerRef = useRef<any>(null);
  const yTextRef = useRef<any>(null);
  const applyingRemote = useRef(false);
  const textRef = useRef(text);
  useEffect(() => { textRef.current = text; }, [text]);

  // Push local edits into yText
  useEffect(() => {
    const yText = yTextRef.current;
    if (!yText || applyingRemote.current) return;
    if (yText.toString() === text) return;
    docRef.current?.transact(() => {
      yText.delete(0, yText.length);
      yText.insert(0, text);
    }, "local");
  }, [text]);

  const updateSelection = (anchor: number, head: number) => {
    const p = providerRef.current;
    if (!p?.awareness) return;
    p.awareness.setLocalStateField("cursor", { anchor, head });
  };

  const setName = (name: string) => {
    meRef.current = { ...meRef.current, name };
    setState((s) => ({ ...s, me: meRef.current }));
    const p = providerRef.current;
    if (p?.awareness) p.awareness.setLocalStateField("user", meRef.current);
  };

  const start = async (roomName?: string): Promise<string> => {
    if (providerRef.current) return state.room ?? "";
    const room = roomName || `zet-${Math.random().toString(36).slice(2, 10)}`;
    const [{ Doc }, { WebrtcProvider }] = await Promise.all([
      import("yjs"),
      import("y-webrtc"),
    ]);
    const ydoc = new Doc();
    const yText = ydoc.getText("doc");
    if (!roomName) yText.insert(0, textRef.current);
    const provider = new WebrtcProvider(`zet.tel:${room}`, ydoc, {
      signaling: ["wss://y-webrtc-eu.fly.dev", "wss://signaling.yjs.dev"],
    } as any);
    docRef.current = ydoc;
    providerRef.current = provider;
    yTextRef.current = yText;

    provider.awareness?.setLocalStateField("user", meRef.current);

    yText.observe(() => {
      applyingRemote.current = true;
      const v = yText.toString();
      if (v !== textRef.current) setText(v);
      queueMicrotask(() => { applyingRemote.current = false; });
    });

    const update = () => {
      const aw = provider.awareness;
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
      setState((s) => ({
        ...s,
        peers: states.size,
        remotes,
        status: provider.connected ? "connected" : "connecting",
      }));
    };
    provider.awareness?.on("change", update);
    provider.on("status", update as any);
    provider.on("synced", update as any);

    setState({ enabled: true, room, peers: 1, status: "connecting", remotes: [], me: meRef.current });
    return room;
  };

  const stop = () => {
    try { providerRef.current?.destroy(); } catch {}
    try { docRef.current?.destroy(); } catch {}
    providerRef.current = null;
    docRef.current = null;
    yTextRef.current = null;
    setState({ enabled: false, room: null, peers: 0, status: "off", remotes: [], me: meRef.current });
  };

  useEffect(() => () => stop(), []);

  return { state, start, stop, updateSelection, setName };
}
