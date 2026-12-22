import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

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
  status: "off" | "connecting" | "connected" | "error";
  transport: { broadcast: boolean; webrtc: boolean; websocket: boolean };
  remotes: RemotePeer[];
  me: { name: string; color: string };
};

// Broadcast payloads as sent by the publish/presence/cursor calls
// below; the handlers still guard the fields they rely on, since
// anyone with the room link can send anything.
type DocUpdatePayload = { clientId: number; revision?: number; text?: string };
type DocRequestPayload = { clientId: number };
type PresencePayload = {
  clientId: number;
  user?: { name?: string; color?: string };
  cursor?: { anchor?: number; head?: number };
};
type CursorPayload = {
  clientId: number;
  user?: { name?: string; color?: string };
  anchor?: number;
  head?: number;
};

const COLORS = [
  "#ef4444",
  "#f59e0b",
  "#10b981",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
  "#14b8a6",
  "#f97316",
];
const NAMES = [
  "Otter",
  "Falcon",
  "Lynx",
  "Heron",
  "Marten",
  "Wren",
  "Vixen",
  "Bison",
  "Crane",
  "Tern",
];
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const roomId = () =>
  `zt-${crypto.getRandomValues(new Uint32Array(2)).join("-").replaceAll("-", "")}`;

// A shared room, honestly: the whole text is broadcast through a
// realtime relay and the last writer wins. There is no merge — two
// people typing at once overwrite each other — and anyone with the
// room link can write. The UI says exactly this.
export function useCollab(text: string, setText: (v: string) => void) {
  const meRef = useRef({ name: pick(NAMES), color: pick(COLORS) });
  const clientIdRef = useRef(Math.floor(Math.random() * 2_000_000_000));
  const textRef = useRef(text);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const roomRef = useRef<string | null>(null);
  const applyingRemote = useRef(false);
  const revisionRef = useRef(0);
  const lastSeenRef = useRef<Record<number, number>>({});
  const cursorsRef = useRef<Record<number, RemotePeer>>({});

  const [state, setState] = useState<CollabState>({
    enabled: false,
    room: null,
    peers: 0,
    status: "off",
    transport: { broadcast: false, webrtc: false, websocket: false },
    remotes: [],
    me: meRef.current,
  });

  useEffect(() => {
    textRef.current = text;
  }, [text]);

  const publishText = useCallback((value: string) => {
    const channel = channelRef.current;
    if (!channel || applyingRemote.current) return;
    const revision = Date.now();
    revisionRef.current = revision;
    channel.send({
      type: "broadcast",
      event: "doc:update",
      payload: { clientId: clientIdRef.current, revision, text: value },
    });
  }, []);

  useEffect(() => {
    if (!state.enabled) return;
    const timer = window.setTimeout(() => publishText(text), 120);
    return () => window.clearTimeout(timer);
  }, [text, state.enabled, publishText]);

  const refreshRemotes = useCallback(() => {
    const now = Date.now();
    const remotes = Object.values(cursorsRef.current).filter(
      (p) => now - (lastSeenRef.current[p.clientId] ?? 0) < 35_000,
    );
    setState((s) => ({
      ...s,
      peers: Math.max(1, remotes.length + 1),
      remotes,
      status: s.enabled ? "connected" : "off",
      transport: { broadcast: true, webrtc: false, websocket: true },
    }));
  }, []);

  const lastSelectionRef = useRef({ anchor: 0, head: 0 });
  const announcePresence = useCallback(() => {
    // The heartbeat re-sends the last real selection; sending 0,0
    // used to teleport every remote cursor to the top each 8 s.
    channelRef.current?.send({
      type: "broadcast",
      event: "presence",
      payload: {
        clientId: clientIdRef.current,
        user: meRef.current,
        cursor: lastSelectionRef.current,
      },
    });
  }, []);

  const start = useCallback(
    async (requestedRoom?: string): Promise<string> => {
      if (channelRef.current) return roomRef.current ?? "";
      const room = requestedRoom || roomId();
      const channel = supabase.channel(`zettel:${room}`, {
        config: {
          broadcast: { self: false, ack: true },
          presence: { key: String(clientIdRef.current) },
        },
      });

      roomRef.current = room;
      channelRef.current = channel;
      setState((s) => ({ ...s, enabled: true, room, peers: 1, status: "connecting" }));

      channel
        .on<DocUpdatePayload>("broadcast", { event: "doc:update" }, ({ payload }) => {
          if (!payload || payload.clientId === clientIdRef.current) return;
          lastSeenRef.current[payload.clientId] = Date.now();
          if (typeof payload.revision === "number" && payload.revision < revisionRef.current)
            return;
          revisionRef.current = payload.revision || Date.now();
          if (typeof payload.text === "string" && payload.text !== textRef.current) {
            applyingRemote.current = true;
            setText(payload.text);
            queueMicrotask(() => {
              applyingRemote.current = false;
            });
          }
          refreshRemotes();
        })
        .on<DocRequestPayload>("broadcast", { event: "doc:request" }, ({ payload }) => {
          if (!payload || payload.clientId === clientIdRef.current) return;
          lastSeenRef.current[payload.clientId] = Date.now();
          publishText(textRef.current);
          refreshRemotes();
        })
        .on<PresencePayload>("broadcast", { event: "presence" }, ({ payload }) => {
          if (!payload || payload.clientId === clientIdRef.current) return;
          lastSeenRef.current[payload.clientId] = Date.now();
          cursorsRef.current[payload.clientId] = {
            clientId: payload.clientId,
            name: payload.user?.name ?? "guest",
            color: payload.user?.color ?? "#888",
            anchor: payload.cursor?.anchor ?? 0,
            head: payload.cursor?.head ?? 0,
          };
          refreshRemotes();
        })
        .on<CursorPayload>("broadcast", { event: "cursor" }, ({ payload }) => {
          if (!payload || payload.clientId === clientIdRef.current) return;
          lastSeenRef.current[payload.clientId] = Date.now();
          cursorsRef.current[payload.clientId] = {
            clientId: payload.clientId,
            name: payload.user?.name ?? "guest",
            color: payload.user?.color ?? "#888",
            anchor: payload.anchor ?? 0,
            head: payload.head ?? 0,
          };
          refreshRemotes();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setState((s) => ({
              ...s,
              status: "connected",
              transport: { broadcast: true, webrtc: false, websocket: true },
            }));
            announcePresence();
            channel.send({
              type: "broadcast",
              event: "doc:request",
              payload: { clientId: clientIdRef.current },
            });
            window.setTimeout(
              () => {
                if (!requestedRoom || revisionRef.current === 0) publishText(textRef.current);
              },
              requestedRoom ? 1400 : 250,
            );
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setState((s) => ({ ...s, status: "error" }));
          }
        });

      return room;
    },
    [announcePresence, publishText, refreshRemotes, setText],
  );

  const stop = useCallback(() => {
    const channel = channelRef.current;
    if (channel) supabase.removeChannel(channel);
    channelRef.current = null;
    roomRef.current = null;
    lastSeenRef.current = {};
    cursorsRef.current = {};
    setState({
      enabled: false,
      room: null,
      peers: 0,
      status: "off",
      transport: { broadcast: false, webrtc: false, websocket: false },
      remotes: [],
      me: meRef.current,
    });
  }, []);

  useEffect(() => {
    if (!state.enabled) return;
    const heartbeat = window.setInterval(() => {
      announcePresence();
      refreshRemotes();
    }, 8000);
    return () => window.clearInterval(heartbeat);
  }, [state.enabled, announcePresence, refreshRemotes]);

  const updateSelection = useCallback((anchor: number, head: number) => {
    lastSelectionRef.current = { anchor, head };
    channelRef.current?.send({
      type: "broadcast",
      event: "cursor",
      payload: { clientId: clientIdRef.current, user: meRef.current, anchor, head },
    });
  }, []);

  const setName = useCallback(
    (name: string) => {
      meRef.current = { ...meRef.current, name: name.trim() || meRef.current.name };
      setState((s) => ({ ...s, me: meRef.current }));
      announcePresence();
    },
    [announcePresence],
  );

  useEffect(() => () => stop(), [stop]);

  return useMemo(
    () => ({ state, start, stop, updateSelection, setName }),
    [state, start, stop, updateSelection, setName],
  );
}
