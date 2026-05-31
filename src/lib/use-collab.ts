// Peer-to-peer collaborative text sync via Yjs + y-webrtc.
// No backend required — uses public WebRTC signaling.
import { useEffect, useRef, useState } from "react";

export type CollabState = {
  enabled: boolean;
  room: string | null;
  peers: number;
  status: "off" | "connecting" | "connected";
};

export function useCollab(
  text: string,
  setText: (v: string) => void,
) {
  const [state, setState] = useState<CollabState>({ enabled: false, room: null, peers: 0, status: "off" });
  const docRef = useRef<any>(null);
  const providerRef = useRef<any>(null);
  const yTextRef = useRef<any>(null);
  const applyingRemote = useRef(false);
  const textRef = useRef(text);
  useEffect(() => { textRef.current = text; }, [text]);

  // Push local edits into yText (naive: replace whole content if changed)
  useEffect(() => {
    const yText = yTextRef.current;
    if (!yText || applyingRemote.current) return;
    if (yText.toString() === text) return;
    docRef.current?.transact(() => {
      yText.delete(0, yText.length);
      yText.insert(0, text);
    }, "local");
  }, [text]);

  const start = async (roomName?: string): Promise<string> => {
    if (providerRef.current) return state.room ?? "";
    const room = roomName || `zet-${Math.random().toString(36).slice(2, 10)}`;
    const [{ Doc }, { WebrtcProvider }] = await Promise.all([
      import("yjs"),
      import("y-webrtc"),
    ]);
    const ydoc = new Doc();
    const yText = ydoc.getText("doc");
    if (!roomName) yText.insert(0, textRef.current); // creator seeds
    const provider = new WebrtcProvider(`zet.tel:${room}`, ydoc, {
      signaling: ["wss://y-webrtc-eu.fly.dev", "wss://signaling.yjs.dev"],
    } as any);
    docRef.current = ydoc;
    providerRef.current = provider;
    yTextRef.current = yText;

    yText.observe(() => {
      applyingRemote.current = true;
      const v = yText.toString();
      if (v !== textRef.current) setText(v);
      queueMicrotask(() => { applyingRemote.current = false; });
    });

    const updatePeers = () => {
      const peers = provider.awareness?.getStates().size ?? 1;
      setState((s) => ({ ...s, peers, status: provider.connected ? "connected" : "connecting" }));
    };
    provider.awareness?.on("change", updatePeers);
    provider.on("status", updatePeers as any);
    provider.on("synced", updatePeers as any);

    setState({ enabled: true, room, peers: 1, status: "connecting" });
    return room;
  };

  const stop = () => {
    try { providerRef.current?.destroy(); } catch {}
    try { docRef.current?.destroy(); } catch {}
    providerRef.current = null;
    docRef.current = null;
    yTextRef.current = null;
    setState({ enabled: false, room: null, peers: 0, status: "off" });
  };

  useEffect(() => () => stop(), []);

  return { state, start, stop };
}
