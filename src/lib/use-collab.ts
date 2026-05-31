// Peer-to-peer collaborative text sync via Yjs + y-webrtc.
// No backend required — uses public WebRTC signaling.
import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { WebrtcProvider } from "y-webrtc";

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
  const docRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<WebrtcProvider | null>(null);
  const yTextRef = useRef<Y.Text | null>(null);
  const applyingRemote = useRef(false);
  const textRef = useRef(text);
  useEffect(() => { textRef.current = text; }, [text]);

  // Push local edits into yText (naive diff: replace whole content if changed)
  useEffect(() => {
    const yText = yTextRef.current;
    if (!yText || applyingRemote.current) return;
    if (yText.toString() === text) return;
    docRef.current?.transact(() => {
      yText.delete(0, yText.length);
      yText.insert(0, text);
    }, "local");
  }, [text]);

  const start = (roomName?: string) => {
    if (providerRef.current) return state.room;
    const room = roomName || `zet-${Math.random().toString(36).slice(2, 10)}`;
    const ydoc = new Y.Doc();
    const yText = ydoc.getText("doc");
    // seed with current text only if we're the creator (no remote sync yet)
    yText.insert(0, textRef.current);
    const provider = new WebrtcProvider(`zet.tel:${room}`, ydoc, {
      signaling: ["wss://y-webrtc-eu.fly.dev", "wss://signaling.yjs.dev"],
    });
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
    providerRef.current?.destroy();
    docRef.current?.destroy();
    providerRef.current = null;
    docRef.current = null;
    yTextRef.current = null;
    setState({ enabled: false, room: null, peers: 0, status: "off" });
  };

  useEffect(() => () => { providerRef.current?.destroy(); docRef.current?.destroy(); }, []);

  return { state, start, stop };
}
