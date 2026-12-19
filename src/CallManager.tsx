import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera, CameraOff, History, Mic, MicOff, Phone, PhoneOff, Video, Volume2, VolumeX, X
} from "lucide-react";
import { requireSupabase } from "./lib/supabase";
import "./calling.css";

type CallKind = "audio" | "video";
type CallStatus = "ringing" | "accepted" | "declined" | "ended" | "missed";
type CallRow = {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  kind: CallKind;
  status: CallStatus;
  created_at: string;
};
type Props = {
  userId: string;
  conversationId: string | null;
  peerId: string | null;
  peerName: string;
  enabled: boolean;
};

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" }
];

let cachedIceServers: RTCIceServer[] | null = null;
let cachedIceServersUntil = 0;

async function getIceServers(): Promise<RTCIceServer[]> {
  if (cachedIceServers && Date.now() < cachedIceServersUntil) return cachedIceServers;

  try {
    const { data, error } = await requireSupabase().functions.invoke("turn-credentials");
    if (error) throw error;
    if (!Array.isArray(data?.iceServers) || data.iceServers.length === 0) {
      throw new Error("TURN credentials are not configured.");
    }

    cachedIceServers = [...data.iceServers, ...FALLBACK_ICE_SERVERS];
    const ttlSeconds = Number(data.ttlSeconds) || 300;
    cachedIceServersUntil = Date.now() + Math.max(30, ttlSeconds - 60) * 1000;
    return cachedIceServers;
  } catch (error) {
    console.warn("[Oye Sun calling] TURN credentials unavailable; using STUN fallback.", error);
    cachedIceServers = null;
    cachedIceServersUntil = 0;
    return FALLBACK_ICE_SERVERS;
  }
}

function CallOverlay({
  call, incoming, peerName, status, elapsed, localStream, remoteStream,
  muted, cameraOff, speakerMuted, error, onAccept, onDecline, onHangup,
  onMute, onCamera, onSpeaker
}: {
  call: CallRow; incoming: boolean; peerName: string; status: string; elapsed: number;
  localStream: MediaStream | null; remoteStream: MediaStream | null; muted: boolean;
  cameraOff: boolean; speakerMuted: boolean; error: string;
  onAccept: () => void; onDecline: () => void; onHangup: () => void;
  onMute: () => void; onCamera: () => void; onSpeaker: () => void;
}) {
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteAudio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (remoteVideo.current && remoteStream) remoteVideo.current.srcObject = remoteStream;
    if (remoteAudio.current && remoteStream) remoteAudio.current.srcObject = remoteStream;
  }, [remoteStream, call.kind]);
  useEffect(() => {
    if (localVideo.current && localStream) localVideo.current.srcObject = localStream;
  }, [localStream]);

  const duration = `${Math.floor(elapsed / 60).toString().padStart(2, "0")}:${(elapsed % 60).toString().padStart(2, "0")}`;

  return (
    <div
      className={`oye-call-overlay ${call.kind === "video" ? "oye-call-video" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={incoming ? "Incoming call" : "Call"}
    >
      {call.kind === "video" ? (
        <div className="oye-call-stage">
          <video
            ref={remoteVideo}
            autoPlay
            muted={speakerMuted}
            playsInline
            className="oye-call-remote"
          />
          <video
            ref={localVideo}
            autoPlay
            muted
            playsInline
            className="oye-call-local"
          />
          <span className="oye-call-peer-label">{peerName}</span>
        </div>
      ) : (
        <audio ref={remoteAudio} autoPlay muted={speakerMuted} />
      )}

      <section className="oye-call-card">
        {call.kind === "audio" && (
          <div className="oye-call-avatar">
            {peerName.trim().slice(0, 1).toUpperCase() || "?"}
          </div>
        )}
        <span className="oye-call-kicker">
          {incoming ? "INCOMING CALL" : call.kind === "video" ? "VIDEO CALL" : "VOICE CALL"}
        </span>
        <h2>{peerName}</h2>
        <p>
          {error || (incoming ? "Wants to talk to you…" : status === "Connected" ? duration : status)}
        </p>

        {incoming ? (
          <div className="oye-call-controls">
            <button
              type="button"
              className="oye-call-control is-decline"
              onClick={onDecline}
              aria-label="Decline call"
            >
              <PhoneOff />
            </button>
            <button
              type="button"
              className="oye-call-control is-accept"
              onClick={onAccept}
              aria-label="Accept call"
            >
              {call.kind === "video" ? <Video /> : <Phone />}
            </button>
          </div>
        ) : (
          <div className="oye-call-controls">
            <button
              type="button"
              className={`oye-call-control ${muted ? "is-muted" : ""}`}
              onClick={onMute}
              aria-label={muted ? "Unmute microphone" : "Mute microphone"}
            >
              {muted ? <MicOff /> : <Mic />}
            </button>
            {call.kind === "video" && (
              <button
                type="button"
                className={`oye-call-control ${cameraOff ? "is-muted" : ""}`}
                onClick={onCamera}
                aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
              >
                {cameraOff ? <CameraOff /> : <Camera />}
              </button>
            )}
            <button
              type="button"
              className={`oye-call-control ${speakerMuted ? "is-muted" : ""}`}
              onClick={onSpeaker}
              aria-label={speakerMuted ? "Unmute call audio" : "Mute call audio"}
            >
              {speakerMuted ? <VolumeX /> : <Volume2 />}
            </button>
            <button
              type="button"
              className="oye-call-control is-decline"
              onClick={onHangup}
              aria-label="End call"
            >
              <PhoneOff />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

export default function CallManager({ userId, conversationId, peerId, peerName, enabled }: Props) {
  const [call, setCall] = useState<CallRow | null>(null);
  const [incoming, setIncoming] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [status, setStatus] = useState("Calling…");
  const [error, setError] = useState("");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRows, setHistoryRows] = useState<CallRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [callNotice, setCallNotice] = useState("");
  const noticeTimerRef = useRef<number | null>(null);

  const callRef = useRef<CallRow | null>(null);
  const incomingRef = useRef(false);
  const channelRef = useRef<any>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const candidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const ringTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const offerStartedRef = useRef(false);
  const busyRef = useRef(false);
  const inboxProcessingRef = useRef(new Set<string>());
  const recoveryTimerRef = useRef<number | null>(null);
  const recoveryDeadlineRef = useRef<number | null>(null);
  const restartInFlightRef = useRef(false);
  const restartAttemptsRef = useRef(0);
  const recoveryActiveRef = useRef(false);

  useEffect(() => {
    setSlot(document.getElementById("oye-call-control-slot"));
  }, [enabled, conversationId]);

  const clearTimers = useCallback(() => {
    if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
    if (elapsedTimerRef.current !== null) window.clearInterval(elapsedTimerRef.current);
    if (recoveryTimerRef.current !== null) window.clearTimeout(recoveryTimerRef.current);
    if (recoveryDeadlineRef.current !== null) window.clearTimeout(recoveryDeadlineRef.current);
    ringTimerRef.current = null;
    elapsedTimerRef.current = null;
    recoveryTimerRef.current = null;
    recoveryDeadlineRef.current = null;
  }, []);

  const disposeMedia = useCallback(() => {
    clearTimers();
    if (channelRef.current) {
      void requireSupabase().removeChannel(channelRef.current);
      channelRef.current = null;
    }
    pcRef.current?.getSenders().forEach(sender => {
      try { sender.track?.stop(); } catch { /* already stopped */ }
    });
    pcRef.current?.close();
    pcRef.current = null;
    localRef.current?.getTracks().forEach(track => track.stop());
    localRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setCall(null);
    setIncoming(false);
    incomingRef.current = false;
    setMuted(false);
    setCameraOff(false);
    setSpeakerMuted(false);
    setElapsed(0);
    setError("");
    setStatus("Calling…");
    setDisplayName("");
    candidatesRef.current = [];
    offerStartedRef.current = false;
    restartInFlightRef.current = false;
    restartAttemptsRef.current = 0;
    recoveryActiveRef.current = false;
    busyRef.current = false;
    callRef.current = null;
  }, [clearTimers]);

  const showCallNotice = useCallback((message: string) => {
    setCallNotice(message);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setCallNotice(""), 6500);
  }, []);

  const startElapsedTimer = useCallback(() => {
    if (elapsedTimerRef.current !== null) return;
    setStatus("Connected");
    elapsedTimerRef.current = window.setInterval(() => setElapsed(value => value + 1), 1000);
  }, []);

  const sendSignal = useCallback(async (event: string, payload: Record<string, unknown>) => {
    const channel = channelRef.current;
    if (!channel) throw new Error("Call signaling is not ready. Please try again.");
    const result = await channel.send({ type: "broadcast", event, payload: { ...payload, from: userId } });
    if (result !== "ok") throw new Error("Could not send call signal.");
  }, [userId]);

  const flushCandidates = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc?.remoteDescription) return;
    const pending = candidatesRef.current.splice(0);
    for (const candidate of pending) {
      try { await pc.addIceCandidate(candidate); } catch (candidateError) { console.warn("Ignoring invalid ICE candidate", candidateError); }
    }
  }, []);

  const requestIceRecovery = useCallback(() => {
    if (!callRef.current || incomingRef.current || restartInFlightRef.current) {
      if (callRef.current && incomingRef.current) {
        void sendSignal("ice-restart-request", {}).catch(signalError => console.warn("Could not request ICE recovery", signalError));
      }
      return;
    }
    if (recoveryTimerRef.current !== null) return;
    recoveryActiveRef.current = true;
    setStatus("Reconnecting…");
    recoveryTimerRef.current = window.setTimeout(() => {
      recoveryTimerRef.current = null;
      const pc = pcRef.current;
      if (!pc || pc.connectionState === "connected") return;
      if (restartAttemptsRef.current >= 3) {
        setStatus("Unable to reconnect. Check your network and try again.");
        return;
      }
      restartAttemptsRef.current += 1;
      restartInFlightRef.current = true;
      void (async () => {
        try {
          const offer = await pc.createOffer({ iceRestart: true });
          await pc.setLocalDescription(offer);
          await sendSignal("webrtc-offer", { offer, iceRestart: true });
          if (recoveryDeadlineRef.current !== null) window.clearTimeout(recoveryDeadlineRef.current);
          recoveryDeadlineRef.current = window.setTimeout(() => {
            recoveryDeadlineRef.current = null;
            restartInFlightRef.current = false;
            if (pcRef.current === pc && pc.connectionState !== "connected") requestIceRecovery();
          }, 8000);
        } catch (restartError) {
          restartInFlightRef.current = false;
          console.warn("ICE restart attempt failed", restartError);
          if (restartAttemptsRef.current < 3) requestIceRecovery();
          else setStatus("Unable to reconnect. Check your network and try again.");
        }
      })();
    }, restartAttemptsRef.current === 0 ? 2500 : 1500);
  }, [sendSignal]);

  const createPeer = useCallback((stream: MediaStream, iceServers: RTCIceServer[]) => {
    const pc = new RTCPeerConnection({ iceServers });
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
    pc.ontrack = event => {
      // Build a fresh stream snapshot for each arriving track. Some browsers deliver
      // audio and video in separate ontrack events while reusing the same MediaStream.
      const incomingTracks = event.streams[0]?.getTracks() || [event.track];
      setRemoteStream(previous => {
        const tracks = new Map((previous?.getTracks() || []).map(track => [track.id, track]));
        for (const track of incomingTracks) tracks.set(track.id, track);
        tracks.set(event.track.id, event.track);
        return new MediaStream([...tracks.values()]);
      });
    };
    pc.onicecandidate = event => {
      if (event.candidate) void sendSignal("ice-candidate", { candidate: event.candidate.toJSON() }).catch(signalError => console.warn(signalError));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        restartInFlightRef.current = false;
        restartAttemptsRef.current = 0;
        recoveryActiveRef.current = false;
        if (recoveryTimerRef.current !== null) window.clearTimeout(recoveryTimerRef.current);
        if (recoveryDeadlineRef.current !== null) window.clearTimeout(recoveryDeadlineRef.current);
        recoveryTimerRef.current = null;
        recoveryDeadlineRef.current = null;
        startElapsedTimer();
      } else if (pc.connectionState === "connecting") {
        setStatus(recoveryActiveRef.current ? "Reconnecting…" : "Connecting…");
      } else if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
        requestIceRecovery();
      }
    };
    pcRef.current = pc;
    return pc;
  }, [sendSignal, startElapsedTimer, requestIceRecovery]);

  const createOfferOnce = useCallback(async () => {
    if (offerStartedRef.current) return;
    const pc = pcRef.current;
    if (!pc || !channelRef.current) return;
    if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
    ringTimerRef.current = null;
    offerStartedRef.current = true;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal("webrtc-offer", { offer });
    } catch (offerError) {
      offerStartedRef.current = false;
      setError(offerError instanceof Error ? offerError.message : "Could not start the call.");
    }
  }, [sendSignal]);

  const subscribeToCall = useCallback(async (row: CallRow) => {
    const client = requireSupabase();
    const channel = client.channel(`oye-sun-call-${row.id}`, {
      config: { private: true, broadcast: { self: false, ack: true } }
    });
    channel
      .on("broadcast", { event: "call-accepted" }, ({ payload }: any) => {
        if (payload?.from === row.callee_id && row.caller_id === userId) void createOfferOnce();
      })
      .on("broadcast", { event: "ice-restart-request" }, ({ payload }: any) => {
        if (payload?.from === row.callee_id && row.caller_id === userId) requestIceRecovery();
      })
      .on("broadcast", { event: "webrtc-offer" }, async ({ payload }: any) => {
        if (payload?.from === row.caller_id && row.callee_id === userId && payload?.offer && pcRef.current) {
          try {
            const peer = pcRef.current;
            await peer.setRemoteDescription(payload.offer);
            await flushCandidates();
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);
            await sendSignal("webrtc-answer", { answer });
            if (payload.iceRestart) {
              restartInFlightRef.current = false;
              recoveryActiveRef.current = true;
              setStatus("Reconnecting…");
            }
          } catch (offerError) {
            setError(offerError instanceof Error ? offerError.message : "Could not answer the call.");
          }
        }
      })
      .on("broadcast", { event: "webrtc-answer" }, async ({ payload }: any) => {
        if (payload?.from === row.callee_id && row.caller_id === userId && payload?.answer && pcRef.current) {
          try {
            await pcRef.current.setRemoteDescription(payload.answer);
            await flushCandidates();
            restartInFlightRef.current = false;
            if (recoveryDeadlineRef.current !== null) window.clearTimeout(recoveryDeadlineRef.current);
            recoveryDeadlineRef.current = null;
          } catch (answerError) { console.warn("Could not apply answer", answerError); }
        }
      })
      .on("broadcast", { event: "ice-candidate" }, async ({ payload }: any) => {
        if (!payload?.candidate || payload?.from === userId || !pcRef.current) return;
        if (!pcRef.current.remoteDescription) candidatesRef.current.push(payload.candidate);
        else {
          try { await pcRef.current.addIceCandidate(payload.candidate); }
          catch (candidateError) { console.warn("Ignoring invalid ICE candidate", candidateError); }
        }
      })
      .on("broadcast", { event: "call-declined" }, ({ payload }: any) => {
        if (payload?.from !== userId) { showCallNotice("Call declined"); disposeMedia(); }
      })
      .on("broadcast", { event: "call-missed" }, ({ payload }: any) => {
        if (payload?.from === row.callee_id && row.caller_id === userId) {
          showCallNotice(`No answer from ${peerName || "your friend"}`);
          disposeMedia();
        }
      })
      .on("broadcast", { event: "call-ended" }, ({ payload }: any) => {
        if (payload?.from !== userId) { showCallNotice("Call ended"); disposeMedia(); }
      })
      .on("broadcast", { event: "call-busy" }, ({ payload }: any) => {
        if (payload?.from === row.callee_id && row.caller_id === userId) { setError("They're already on another call."); }
      });

    try {
      await new Promise<void>((resolve, reject) => {
        channel.subscribe((state: string) => {
          if (state === "SUBSCRIBED") resolve();
          else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") reject(new Error("Could not connect to call signaling."));
        });
      });
    } catch (subscribeError) {
      void client.removeChannel(channel);
      throw subscribeError;
    }
    channelRef.current = channel;
  }, [userId, createOfferOnce, flushCandidates, sendSignal, disposeMedia, showCallNotice, displayName, peerName, requestIceRecovery]);

  useEffect(() => {
    if (!userId) return;
    const client = requireSupabase();
    // Calls are already in supabase_realtime and protected by participant-only RLS.
    // Use a public Postgres Changes channel here; private=true is for Broadcast authorization.
    const inbox = client.channel(`oye-sun-call-inbox-${userId}`);
    inbox.on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "calls",
      filter: `callee_id=eq.${userId}`
    }, async ({ new: inserted }: any) => {
      const row = inserted as CallRow;
      if (row.status !== "ringing" || row.callee_id !== userId) return;
      // Postgres Changes can replay an INSERT during reconnects. A replay of
      // the same call is not a second call and must never mark the active row missed.
      if (callRef.current?.id === row.id || inboxProcessingRef.current.has(row.id)) return;
      if (callRef.current || busyRef.current) {
        await client.from("calls").update({ status: "missed", updated_at: new Date().toISOString() }).eq("id", row.id);
        return;
      }
      busyRef.current = true;
      inboxProcessingRef.current.add(row.id);
      try {
        await subscribeToCall(row);
        // The caller can cancel or time out while this recipient is joining the
        // private signaling channel. Re-check the row before showing a stale ring UI.
        const { data: latestCall, error: latestCallError } = await client
          .from("calls")
          .select("status")
          .eq("id", row.id)
          .maybeSingle();
        if (latestCallError) throw latestCallError;
        if (latestCall && latestCall.status !== "ringing") {
          disposeMedia();
          return;
        }
        callRef.current = row;
        inboxProcessingRef.current.delete(row.id);
        setCall(row);
        setIncoming(true);
        incomingRef.current = true;
        setStatus("Incoming call…");
        const { data } = await client.from("profiles").select("display_name,username").eq("id", row.caller_id).maybeSingle();
        setDisplayName(data?.display_name || data?.username || "Your friend");
        ringTimerRef.current = window.setTimeout(async () => {
          if (callRef.current?.id !== row.id || !incomingRef.current) return;
          await client.from("calls").update({ status: "missed", updated_at: new Date().toISOString() }).eq("id", row.id);
          showCallNotice(`Missed ${row.kind} call from ${data?.display_name || data?.username || "your friend"}`);
          try { await sendSignal("call-missed", {}); } catch { /* caller may have disconnected */ }
          disposeMedia();
        }, 45000);
      } catch (subscribeError) {
        console.error("Incoming call setup failed", subscribeError);
        await client.from("calls").update({ status: "missed", updated_at: new Date().toISOString() }).eq("id", row.id);
        inboxProcessingRef.current.delete(row.id);
        // A failed setup may already have opened the private signaling channel.
        disposeMedia();
      }
    }).subscribe((state: string, error?: Error) => {
      console.info("[Oye Sun calling] inbox subscription:", state, error || "");
      if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
        console.error("Call inbox channel unavailable:", state, error);
      }
    });
    return () => { void client.removeChannel(inbox); };
  }, [userId, subscribeToCall, sendSignal, disposeMedia, showCallNotice]);

  useEffect(() => {
    const onOnline = () => {
      if (callRef.current && !incomingRef.current && pcRef.current?.connectionState !== "connected") requestIceRecovery();
      else if (callRef.current && incomingRef.current) {
        void sendSignal("ice-restart-request", {}).catch(() => {});
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [requestIceRecovery, sendSignal]);

  useEffect(() => () => {
    clearTimers();
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    if (channelRef.current) void requireSupabase().removeChannel(channelRef.current);
    pcRef.current?.close();
    localRef.current?.getTracks().forEach(track => track.stop());
  }, [clearTimers]);

  async function startCall(kind: CallKind) {
    if (!conversationId || !peerId || !enabled || callRef.current || busyRef.current) return;
    setError("");
    busyRef.current = true;
    try {
      const [media, iceServers] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ audio: true, video: kind === "video" }),
        getIceServers()
      ]);
      localRef.current = media;
      setLocalStream(media);
      const { data, error: insertError } = await requireSupabase().from("calls").insert({
        conversation_id: conversationId, caller_id: userId, callee_id: peerId, kind, status: "ringing"
      }).select("*").single();
      if (insertError) throw insertError;
      const row = data as CallRow;
      callRef.current = row;
      setCall(row);
      setDisplayName(peerName || "Your friend");
      setIncoming(false);
      setStatus("Ringing…");
      await subscribeToCall(row);
      createPeer(media, iceServers);
      // The callee may accept while our private channel is still connecting.
      const { data: fresh } = await requireSupabase().from("calls").select("status").eq("id", row.id).maybeSingle();
      if (fresh?.status === "accepted") {
        await createOfferOnce();
      } else {
        ringTimerRef.current = window.setTimeout(async () => {
          if (callRef.current?.id !== row.id || elapsedTimerRef.current !== null) return;
          await requireSupabase().from("calls").update({ status: "missed", updated_at: new Date().toISOString() }).eq("id", row.id);
          showCallNotice(`No answer from ${peerName || "your friend"}`);
          try { await sendSignal("call-missed", {}); } catch { /* callee may have disconnected */ }
          disposeMedia();
        }, 45000);
      }
    } catch (callError) {
      console.error("Could not start call", callError);
      setError(callError instanceof Error ? callError.message : "Could not start the call. Check microphone and camera permissions.");
      if (!callRef.current) {
        localRef.current?.getTracks().forEach(track => track.stop());
        localRef.current = null;
        setLocalStream(null);
        busyRef.current = false;
      } else {
        await requireSupabase().from("calls").update({ status: "missed", updated_at: new Date().toISOString() }).eq("id", callRef.current.id);
        disposeMedia();
      }
    }
  }

  async function acceptCall() {
    const row = callRef.current;
    if (!row || !incoming) return;
    setError("");
    let accepted = false;
    try {
      const [media, iceServers] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ audio: true, video: row.kind === "video" }),
        getIceServers()
      ]);
      localRef.current = media;
      setLocalStream(media);
      const { data, error: updateError } = await requireSupabase().from("calls")
        .update({ status: "accepted", updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("callee_id", userId).eq("status", "ringing").select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error("This call is no longer available.");
      accepted = true;
      if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
      setIncoming(false);
      incomingRef.current = false;
      setStatus("Connecting…");
      createPeer(media, iceServers);
      await sendSignal("call-accepted", {});
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : "Could not accept the call. Check media permissions.");
      localRef.current?.getTracks().forEach(track => track.stop());
      localRef.current = null;
      setLocalStream(null);
      // If the database accepted the call but signaling failed, don't leave a
      // half-open call on either device. Permission failures before acceptance
      // keep the incoming prompt available so the user can retry.
      if (accepted) {
        try {
          await requireSupabase().from("calls").update({ status: "ended", updated_at: new Date().toISOString() })
            .eq("id", row.id).eq("callee_id", userId).eq("status", "accepted");
          await sendSignal("call-ended", {});
        } catch { /* the other participant may already be offline */ }
        disposeMedia();
      }
    }
  }

  async function declineCall() {
    const row = callRef.current;
    try {
      if (row) {
        await requireSupabase().from("calls").update({ status: "declined", updated_at: new Date().toISOString() })
          .eq("id", row.id).eq("callee_id", userId).eq("status", "ringing");
        try { await sendSignal("call-declined", {}); } catch { /* remote may already have disconnected */ }
      }
    } finally {
      disposeMedia();
    }
  }

  async function hangup() {
    const row = callRef.current;
    try {
      if (row) {
        await requireSupabase().from("calls").update({ status: "ended", updated_at: new Date().toISOString() })
          .eq("id", row.id).or(`caller_id.eq.${userId},callee_id.eq.${userId}`);
        try { await sendSignal("call-ended", {}); } catch { /* remote may already have disconnected */ }
      }
    } finally {
      disposeMedia();
    }
  }

  function toggleMute() {
    if (!localRef.current) return;
    const next = !muted;
    localRef.current.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  }
  function toggleCamera() {
    if (!localRef.current) return;
    const next = !cameraOff;
    localRef.current.getVideoTracks().forEach(track => { track.enabled = !next; });
    setCameraOff(next);
  }
  function toggleSpeaker() {
    setSpeakerMuted(value => !value);
  }

  async function openCallHistory() {
    if (!conversationId) return;
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError("");
    const { data, error: queryError } = await requireSupabase().from("calls")
      .select("id,conversation_id,caller_id,callee_id,kind,status,created_at")
      .eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(30);
    if (queryError) setHistoryError("Could not load call history. Please try again.");
    else setHistoryRows((data || []) as CallRow[]);
    setHistoryLoading(false);
  }

  const controls = enabled && slot ? createPortal(<div className="oye-call-buttons">
    <button type="button" className="icon-button" title="Audio call" aria-label="Start audio call" disabled={!!call} onClick={() => void startCall("audio")}><Phone size={18} /></button>
    <button type="button" className="icon-button" title="Video call" aria-label="Start video call" disabled={!!call} onClick={() => void startCall("video")}><Video size={18} /></button>
    <button type="button" className="icon-button" title="Call history" aria-label="Call history" onClick={() => void openCallHistory()}><History size={18} /></button>
  </div>, slot) : null;

  return <>
    {controls}
    {historyOpen && <div className="oye-call-history-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setHistoryOpen(false); }}>
      <section className="oye-call-history" role="dialog" aria-modal="true" aria-label="Call history">
        <header><div><span className="oye-call-kicker">RECENT ACTIVITY</span><h2>Call history</h2><p>{peerName || "This conversation"}</p></div><button type="button" aria-label="Close call history" onClick={() => setHistoryOpen(false)}><X size={19} /></button></header>
        {historyLoading ? <p className="oye-call-history-empty">Loading call history…</p> : historyError ? <p className="oye-call-history-error" role="alert">{historyError}</p> : historyRows.length === 0 ? <p className="oye-call-history-empty">No calls yet. Your calls will show up here.</p> : <ul>{historyRows.map(row => {
          const missed = row.status === "missed";
          const declined = row.status === "declined";
          const outgoing = row.caller_id === userId;
          const label = missed ? (outgoing ? "No answer" : "Missed call") : declined ? (outgoing ? "Declined" : "You declined") : row.status === "ended" || row.status === "accepted" ? "Call ended" : "Call not completed";
          return <li key={row.id}><span className={`oye-call-history-icon ${missed || declined ? "is-missed" : ""}`}>{row.kind === "video" ? <Video size={17} /> : <Phone size={17} />}</span><div className="oye-call-history-detail"><strong>{label}</strong><span>{outgoing ? "Outgoing" : "Incoming"} · {row.kind === "video" ? "Video" : "Audio"}</span></div><time>{new Date(row.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time></li>;
        })}</ul>}
      </section>
    </div>}
    {callNotice && <div className="oye-call-notice" role="status" aria-live="polite">{callNotice}<button type="button" aria-label="Dismiss call notification" onClick={() => setCallNotice("")}>×</button></div>}
    {call && <CallOverlay
      call={call} incoming={incoming} peerName={displayName || peerName || "Your friend"}
      status={status} elapsed={elapsed} localStream={localStream} remoteStream={remoteStream}
      muted={muted} cameraOff={cameraOff} speakerMuted={speakerMuted} error={error}
      onAccept={() => void acceptCall()} onDecline={() => void declineCall()}
      onHangup={() => void hangup()} onMute={toggleMute} onCamera={toggleCamera} onSpeaker={toggleSpeaker}
    />}
    {!call && error && <div className="oye-call-error" role="alert">{error}<button type="button" onClick={() => setError("")} aria-label="Dismiss call error">×</button></div>}
  </>;
}
