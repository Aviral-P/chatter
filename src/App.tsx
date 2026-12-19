import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type TouchEvent, type PointerEvent } from "react";
import {
  MessageCircle, Users, UserPlus, UserMinus, Crown, Search, Settings, LogOut, Plus, Send, Paperclip, Clock,
  Image as ImageIcon, Video, MoreHorizontal, X, Check, ArrowLeft, Trash2, User,
  Bell, ShieldCheck, Smile, Menu, ChevronDown, Loader2, Camera, CheckCheck, Eye, EyeOff, Reply, Pencil, Mic, Square, Pin, Forward, Sun, Moon, Play, Pause
} from "lucide-react";
import { isSupabaseConfigured, requireSupabase, supabase } from "./lib/supabase";
import type { Conversation, Friendship, Message, Profile } from "./types";
import CallManager from "./CallManager";
import { playAppSound, type AppSound } from "./lib/sounds";

type Tab = "chats" | "friends" | "requests";
type GroupMember = { user_id: string; display_name: string; username: string; avatar_url: string | null; role: "admin" | "member"; joined_at: string };
type MessageReaction = { emoji: string; user_ids: string[] };
const REACTION_EMOJIS = ["❤️", "😂", "😮", "😢", "👍", "🔥", "🎉", "🙏"];
const initials = (s?: string | null) => (s || "?").trim().split(/\s+/).slice(0, 2).map(x => x[0]).join("").toUpperCase();
const time = (s?: string) => s ? new Date(s).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
const dateLabel = (s: string) => {
  const d = new Date(s), today = new Date();
  return d.toDateString() === today.toDateString() ? time(s) : d.toLocaleDateString([], { month: "short", day: "numeric" });
};
const lastSeenLabel = (value?: string | null) => {
  if (!value) return "Last seen a while ago";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "Last seen just now";
  if (minutes < 60) return `Last seen ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last seen ${hours}h ago`;
  return `Last seen ${Math.floor(hours / 24)}d ago`;
};

function Avatar({ profile, size = "md", online = false }: { profile?: Partial<Profile> | null; size?: "sm" | "md" | "lg"; online?: boolean }) {
  const cls = size === "sm" ? "avatar avatar-sm" : size === "lg" ? "avatar avatar-lg" : "avatar";
  const label = profile?.display_name || profile?.username || "?";
  const seed = [...label].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const palettes = [
    { bg: "#ff765e", face: "#ffd2a1", hair: "#3a2930", detail: "#087f78" },
    { bg: "#65dfbd", face: "#9b5d3e", hair: "#25251f", detail: "#ffcf55" },
    { bg: "#ffd34f", face: "#f3b98e", hair: "#6a3c2d", detail: "#e878a2" },
    { bg: "#e878a2", face: "#f1c6a5", hair: "#46304f", detail: "#65dfbd" },
    { bg: "#80b8ef", face: "#b97855", hair: "#29251f", detail: "#ff765e" },
    { bg: "#b7a0f5", face: "#f1c49a", hair: "#69432f", detail: "#ffd34f" }
  ];
  const palette = palettes[seed % palettes.length];
  const style = seed % 4;
  return <span className={`${cls} avatar-wrap ${profile?.avatar_url ? "avatar-photo" : "avatar-cartoon"}`}>
    {profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : <svg viewBox="0 0 64 64" role="img" aria-label={`${label} avatar`} className={`cartoon-face face-${style}`}>
      <rect width="64" height="64" rx="13" fill={palette.bg} />
      {style === 0 && <path d="M10 31Q5 5 29 10Q52 2 56 28L51 23Q43 13 31 19Q18 12 10 31Z" fill={palette.hair} />}
      {style === 1 && <path d="M9 29Q5 8 24 11L29 5L36 12Q56 5 56 31L48 24Q31 15 15 27Z" fill={palette.hair} />}
      {style === 2 && <path d="M8 30Q5 7 25 9Q48 3 56 28L48 22L42 12L35 23L25 13L15 27Z" fill={palette.hair} />}
      {style === 3 && <path d="M8 28Q7 7 30 8Q53 6 56 29L49 20Q31 13 14 25Z" fill={palette.hair} />}
      <ellipse cx="32" cy="37" rx="20" ry="22" fill={palette.face} stroke="#24251f" strokeWidth="2" />
      <path d="M12 29Q10 9 30 10Q49 7 54 28Q43 18 31 20Q19 17 12 29Z" fill={palette.hair} />
      {style === 1 ? <><circle cx="23" cy="36" r="5" fill="#fff"/><circle cx="41" cy="36" r="5" fill="#fff"/><circle cx="24" cy="37" r="2.5" fill="#24251f"/><circle cx="40" cy="37" r="2.5" fill="#24251f"/></> : <><ellipse cx="23" cy="36" rx="2.7" ry="3.5" fill="#24251f"/><ellipse cx="41" cy="36" rx="2.7" ry="3.5" fill="#24251f"/></>}
      <circle cx="16" cy="43" r="4" fill="#f28a82" opacity=".65"/><circle cx="48" cy="43" r="4" fill="#f28a82" opacity=".65"/>
      {style === 2 ? <path d="M24 47Q32 41 40 47Q32 57 24 47Z" fill="#b94748" stroke="#24251f" strokeWidth="1.5"/> : <path d="M25 47Q32 53 39 47" fill="none" stroke="#24251f" strokeWidth="2.5" strokeLinecap="round"/>}
      {style === 3 && <><path d="M12 34H27M37 34H52" stroke={palette.detail} strokeWidth="3" strokeLinecap="round"/><path d="M27 34H37" stroke={palette.detail} strokeWidth="2"/></>}
      {style === 0 && <path d="M30 7Q25 1 22 5M34 7Q39 0 43 5" stroke={palette.detail} strokeWidth="3" strokeLinecap="round"/>}
      {style === 1 && <path d="M26 18Q32 11 38 18" fill="none" stroke={palette.detail} strokeWidth="3" strokeLinecap="round"/>}
    </svg>}
    {online && <i className="online-dot" />}
  </span>;
}

function AuthScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const db = requireSupabase();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") || "").trim();
    const password = String(f.get("password") || "");
    const validEmail = /^(?!.*\.\.)[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(email);
    if (!validEmail) { setError("Enter a valid email address, such as name@example.com."); setBusy(false); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters long."); setBusy(false); return; }
    try {
      if (mode === "signup") {
        const username = String(f.get("username")).trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
        const { data, error } = await db.auth.signUp({
          email, password,
          options: { data: { username, display_name: String(f.get("display_name")) } }
        });
        if (error) throw error;
        if (!data.session) setNotice("Account created. Check your email to confirm, then sign in.");
      } else {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Authentication failed."); }
    finally { setBusy(false); }
  }

  return <div className="auth-layout">
    <section className="auth-art">
      <div className="brand"><img className="brand-mark-art" src="/oye-sun-mark.svg" alt="" /><span>Oye Sun!</span></div>
      <div className="auth-art-copy"><img className="auth-mascot" src="/oye-sun-mascot.svg" alt="Oye Sun mascot waving hello" />
        <span className="eyebrow">DOSTI KA DIGITAL ADDA ✦</span>
        <h1>Apne log.<br /><em>Apni baatein.</em></h1>
        <p>Memes bhejo. Gossip karo. Apne gang ke saath connected raho.</p>
        <div className="avatar-stack"><Avatar profile={{ display_name: "A" }} /><Avatar profile={{ display_name: "S" }} /><Avatar profile={{ display_name: "R" }} /><Avatar profile={{ display_name: "M" }} /><span>Your circle, all together.</span></div>
      </div>
      <div className="auth-foot">Private by design · Built for your circle</div>
    </section>
    <section className="auth-form-side">
      <div className="auth-form-wrap">
        <div className="brand mobile-brand"><img className="brand-mark-art" src="/oye-sun-mark.svg" alt="" /><span>Oye Sun!</span></div>
        <span className="eyebrow">AA GAYE? OYE SUN!</span>
        <h2>{mode === "login" ? "Wapas aa gaye?" : "Apna account banao"}</h2>
        <p className="subtext">{mode === "login" ? "Tumhare log aur gappe miss kar rahe the." : "Apne gang se judne mein bas ek minute."}</p>
        <form onSubmit={submit} className="stack-form">
          {mode === "signup" && <>
            <label>Display name<input name="display_name" className="input" placeholder="What should friends call you?" required /></label>
            <label>Username<input name="username" className="input" placeholder="e.g. aviral05" minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" required /></label>
          </>}
          <label>Email<input name="email" type="email" className="input" placeholder="you@example.com" autoComplete="email" required /></label>
          <label>Password<div className="password-field"><input name="password" type={passwordVisible ? "text" : "password"} className="input" minLength={6} placeholder="At least 6 characters" autoComplete={mode === "login" ? "current-password" : "new-password"} required /><button className="password-toggle" type="button" aria-label={passwordVisible ? "Hide password" : "Show password"} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(v => !v)}>{passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
          <button className="button primary full" disabled={busy}>{busy ? <Loader2 className="spin" size={17} /> : null}{mode === "login" ? "Andar aao" : "Account banao"}</button>
        </form>
        {error && <p className="error-text">{error}</p>}{notice && <p className="success-text">{notice}</p>}
        <p className="auth-switch">{mode === "login" ? "Pehli baar aaye ho?" : "Pehle se account hai?"} <button onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); setNotice(""); setPasswordVisible(false); }}>{mode === "login" ? "Account banao" : "Andar aao"}</button></p>
        <p className="tiny muted center">By continuing, you agree to be kind to your people. 💜</p>
      </div>
    </section>
  </div>;
}

function SetupScreen() {
  return <div className="setup-screen"><div className="setup-card">
    <div className="brand"><img className="brand-mark-art" src="/oye-sun-mark.svg" alt="" /><span>Oye Sun!</span></div>
    <span className="eyebrow">ONE-TIME SETUP</span><h2>Connect your Supabase project</h2>
    <p className="subtext">The app source is ready. Connect a Supabase project to enable accounts, persistent chat history, realtime messaging and media storage.</p>
    <ol className="setup-list"><li>Create a Supabase project.</li><li>Run <code>supabase/schema.sql</code> in the Supabase SQL Editor.</li><li>Copy <code>.env.example</code> to <code>.env</code> and add your Project URL and anon key.</li><li>Enable Realtime for the <code>messages</code> table in Database → Replication.</li><li>Set your Vercel URL in Supabase Auth → URL Configuration.</li></ol>
    <a className="button primary inline-button" href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">Open Supabase <span>↗</span></a>
    <p className="tiny muted">Never expose a Supabase service-role key in frontend code.</p>
  </div></div>;
}


function AudioMessagePlayer({ src, mine = false }: { src: string; mine?: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioLoading, setAudioLoading] = useState(true);
  const [audioFailed, setAudioFailed] = useState(false);
  const formatTime = (value: number) => {
    if (!Number.isFinite(value)) return "0:00";
    const seconds = Math.max(0, Math.floor(value));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  };
  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => setPlaying(false));
    else audio.pause();
  };
  return <div className={`audio-message-player ${mine ? "audio-message-mine" : ""}`}>
    <audio ref={audioRef} src={src} preload="metadata" onLoadStart={() => { setAudioLoading(true); setAudioFailed(false); }} onCanPlay={() => setAudioLoading(false)} onLoadedMetadata={e => { setDuration(e.currentTarget.duration || 0); setAudioLoading(false); }} onError={() => { setAudioLoading(false); setAudioFailed(true); }} onTimeUpdate={e => setCurrent(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setCurrent(0); }} />
    <button type="button" className="audio-play-button" onClick={toggle} disabled={audioLoading || audioFailed} aria-label={audioFailed ? "Voice message unavailable" : playing ? "Pause voice message" : "Play voice message"}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
    <div className="audio-track-wrap">
      <div className={`audio-wave ${audioLoading ? "audio-wave-loading" : ""} ${playing ? "audio-wave-playing" : ""}`} aria-hidden="true">{Array.from({length: 30}, (_, i) => <i key={i} className={duration > 0 && i / 30 <= current / duration ? "played" : ""} style={{height: `${[9,15,22,13,27,17,11,24,15,29,18,12,22,16,26,10,20,28,14,22,12,25,17,9,21,15,27,12,19,14][i]}px`}} />)}</div>
      <input className="audio-seek" aria-label="Seek voice message" type="range" min="0" max={duration || 1} step="0.1" value={Math.min(current, duration || 1)} onChange={e => { const value = Number(e.target.value); if (audioRef.current) audioRef.current.currentTime = value; setCurrent(value); }} />
      <div className="audio-time"><span>{audioFailed ? "Unable to load audio" : audioLoading ? "Loading voice message…" : formatTime(current)}</span><span>{formatTime(duration)}</span></div>
    </div>
    <span className="audio-message-tag">VOICE</span>
  </div>;
}

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => { try { return localStorage.getItem("chatter-theme") === "light" ? "light" : "dark"; } catch { return "dark"; } });
  const [soundSettings, setSoundSettings] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("chatter-sounds") || "{}");
      return { enabled: saved.enabled !== false, sent: saved.sent !== false, reactions: saved.reactions !== false, notifications: saved.notifications !== false };
    } catch { return { enabled: true, sent: true, reactions: true, notifications: true }; }
  });
  const soundSettingsRef = useRef(soundSettings);
  useEffect(() => {
    soundSettingsRef.current = soundSettings;
    try { localStorage.setItem("chatter-sounds", JSON.stringify(soundSettings)); } catch { /* storage may be unavailable */ }
  }, [soundSettings]);
  const playSound = (kind: AppSound) => {
    const settings = soundSettingsRef.current;
    const allowed = settings.enabled && (kind === "sent" ? settings.sent : kind === "reaction" ? settings.reactions : settings.notifications);
    if (allowed) playAppSound(kind);
  };
  const [sessionReady, setSessionReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<Tab>("chats");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [friends, setFriends] = useState<Profile[]>([]);
  const [requests, setRequests] = useState<Friendship[]>([]);
  const [active, setActive] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [disappearingMode, setDisappearingMode] = useState<"immediate" | "12h">("12h");
  const [disappearingReady, setDisappearingReady] = useState(false);
  const viewedMessageIdsRef = useRef<Set<string>>(new Set());
  const pendingMessageViewWritesRef = useRef<Set<Promise<void>>>(new Set());
  const messageExpiryTimersRef = useRef<Record<string, number>>({});
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [pinnedMessageIds, setPinnedMessageIds] = useState<string[]>([]);
  const [forwardingMessage, setForwardingMessage] = useState<Message | null>(null);
  const [forwardTargetId, setForwardTargetId] = useState("");
  const [search, setSearch] = useState("");
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState("");
  const [messageSearchIndex, setMessageSearchIndex] = useState(0);
  const [people, setPeople] = useState<Profile[]>([]);
  const [peopleQuery, setPeopleQuery] = useState("");
  const [composer, setComposer] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [mobileChat, setMobileChat] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusRows, setStatusRows] = useState<any[]>([]);
  const [statusText, setStatusText] = useState("");
  const [statusFile, setStatusFile] = useState<File | null>(null);
  const [statusViewers, setStatusViewers] = useState<any[]>([]);
  const [viewingStatusId, setViewingStatusId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [groupDetailsOpen, setGroupDetailsOpen] = useState(false);
  const [groupRoster, setGroupRoster] = useState<GroupMember[]>([]);
  const [groupAddMembers, setGroupAddMembers] = useState<string[]>([]);
  const [groupEditName, setGroupEditName] = useState("");
  const [menuMessage, setMenuMessage] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [messageReactions, setMessageReactions] = useState<Record<string, MessageReaction[]>>({});
  const [reactionPickerFor, setReactionPickerFor] = useState<string | null>(null);
  const [friendOpen, setFriendOpen] = useState(false);
  const [friendSearch, setFriendSearch] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileUsername, setProfileUsername] = useState("");
  const [profileFile, setProfileFile] = useState<File | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [memberReadAt, setMemberReadAt] = useState<Array<{ user_id: string; last_read_at: string | null }>>([]);
  const conversationChannelRef = useRef<any>(null);
  const typingStopTimerRef = useRef<number | null>(null);
  const typingRemoteTimersRef = useRef<Record<string, number>>({});
  const typingLastSentRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const preserveScrollHeightRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const messageHoldTimerRef = useRef<number | null>(null);
  const messagePointerStartRef = useRef<{ x: number; y: number; message: Message; pointerId: number } | null>(null);
  const messageHoldTriggeredRef = useRef(false);
  const clearMessageHold = () => {
    if (messageHoldTimerRef.current !== null) window.clearTimeout(messageHoldTimerRef.current);
    messageHoldTimerRef.current = null;
  };
  const startMessagePointer = (event: PointerEvent<HTMLDivElement>, message: Message) => {
    if (event.pointerType !== "touch" || message.deleted_for_everyone || event.button !== 0) return;
    clearMessageHold();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* capture may be unavailable */ }
    messagePointerStartRef.current = { x: event.clientX, y: event.clientY, message, pointerId: event.pointerId };
    messageHoldTriggeredRef.current = false;
    messageHoldTimerRef.current = window.setTimeout(() => {
      messageHoldTriggeredRef.current = true;
      setMenuMessage(null);
      setReactionPickerFor(message.id);
    }, 520);
  };
  const moveMessagePointer = (event: PointerEvent<HTMLDivElement>) => {
    const start = messagePointerStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    if (Math.abs(event.clientX - start.x) > 10 || Math.abs(event.clientY - start.y) > 10) clearMessageHold();
  };
  const endMessagePointer = (event: PointerEvent<HTMLDivElement>) => {
    clearMessageHold();
    const start = messagePointerStartRef.current;
    messagePointerStartRef.current = null;
    if (!start || start.pointerId !== event.pointerId || messageHoldTriggeredRef.current) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const towardEdge = start.message.sender_id === userId ? dx > 38 : dx < -38;
    if (towardEdge && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setReplyTo(start.message);
      setReactionPickerFor(null);
      setMenuMessage(null);
    }
  };
  useEffect(() => {
    if (!reactionPickerFor) return;
    const closeOnOutsideTap = (event: globalThis.PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".reaction-picker")) return;
      setReactionPickerFor(null);
    };
    document.addEventListener("pointerdown", closeOnOutsideTap);
    return () => document.removeEventListener("pointerdown", closeOnOutsideTap);
  }, [reactionPickerFor]);
  useEffect(() => {
    const viewport = window.visualViewport;
    const updateViewport = () => {
      const height = viewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty("--app-vh", `${height}px`);
      document.documentElement.style.setProperty("--keyboard-inset", `${Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0))}px`);
    };
    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);
    return () => {
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
      document.documentElement.style.removeProperty("--app-vh");
      document.documentElement.style.removeProperty("--keyboard-inset");
    };
  }, []);

  useEffect(() => {
    if (!replyTo && !forwardingMessage) return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector(".composer-wrap")?.scrollIntoView({ block: "end", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [replyTo, forwardingMessage]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("chatter-theme", theme); } catch { /* storage may be unavailable */ }
  }, [theme]);

  const db = supabase;
  const messageSearchResults = useMemo(() => {
    const query = messageSearchQuery.trim().toLocaleLowerCase();
    if (!query) return [];
    return messages.filter(message => !message.deleted_for_everyone && (message.content || "").toLocaleLowerCase().includes(query));
  }, [messages, messageSearchQuery]);

  useEffect(() => { setMessageSearchIndex(0); }, [messageSearchQuery, active?.id]);

  useEffect(() => {
    const match = messageSearchResults[messageSearchIndex];
    if (!messageSearchOpen || !match) return;
    document.getElementById(`message-${match.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [messageSearchOpen, messageSearchResults, messageSearchIndex]);

  const moveMessageSearch = (direction: number) => {
    if (!messageSearchResults.length) return;
    setMessageSearchIndex(index => (index + direction + messageSearchResults.length) % messageSearchResults.length);
  };

  useEffect(() => () => { if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop(); }, []);

  useEffect(() => {
    if (!file?.type.startsWith("audio/")) { setVoicePreviewUrl(null); return; }
    const url = URL.createObjectURL(file);
    setVoicePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const notify = useCallback((s: string) => { setToast(s); window.setTimeout(() => setToast(""), 3200); }, []);

  const loadProfile = useCallback(async (id: string) => {
    const client = requireSupabase();
    let { data, error } = await client.from("profiles").select("*").eq("id", id).single();
    if (error && error.code === "PGRST116") {
      const { data: auth } = await client.auth.getUser();
      const u = auth.user;
      if (!u) return;
      const username = String(u.user_metadata?.username || `user_${id.slice(0, 8)}`).toLowerCase();
      const result = await client.from("profiles").upsert({
        id, email: u.email, username, display_name: u.user_metadata?.display_name || u.email?.split("@")[0] || "New friend"
      }, { onConflict: "id" }).select("*").single();
      data = result.data;
      error = result.error;
    }
    if (!error && data) {
      setProfile(data as Profile); setProfileName(data.display_name); setProfileUsername(data.username);
    } else if (error) notify(error.message);
  }, [notify]);

  const loadFriends = useCallback(async () => {
    if (!userId) return;
    const client = requireSupabase();
    const { data, error } = await client.from("friendships").select("*")
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
    if (error) { notify(error.message); return; }
    const accepted = (data || []).filter((x: Friendship) => x.status === "accepted");
    const ids = accepted.map((x: Friendship) => x.requester_id === userId ? x.addressee_id : x.requester_id);
    const incoming = (data || []).filter((x: Friendship) => x.status === "pending" && x.addressee_id === userId);
    const profileIds = [...new Set([...ids, ...incoming.map((x: Friendship) => x.requester_id)])];
    const { data: profiles } = profileIds.length ? await client.from("profiles").select("*").in("id", profileIds) : { data: [] };
    const profileMap = new Map((profiles || []).map((p: Profile) => [p.id, p]));
    setFriends(ids.map((id: string) => profileMap.get(id)).filter(Boolean) as Profile[]);
    setRequests(incoming.map((r: Friendship) => ({ ...r, requester: profileMap.get(r.requester_id) })) as Friendship[]);
  }, [userId, notify]);

  useEffect(() => {
    if (!friends.length) return;
    const ids = friends.map(friend => friend.id);
    let cancelled = false;
    const refreshLastSeen = async () => {
      const { data, error } = await requireSupabase().from("profiles").select("id,last_seen_at").in("id", ids);
      if (error || cancelled || !data) return;
      const seen = new Map(data.map((row: { id: string; last_seen_at: string | null }) => [row.id, row.last_seen_at]));
      setFriends(previous => previous.map(friend => seen.has(friend.id) ? { ...friend, last_seen_at: seen.get(friend.id) } : friend));
    };
    void refreshLastSeen();
    const interval = window.setInterval(refreshLastSeen, 60000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [friends.map(friend => friend.id).join("|")]);

  const loadConversations = useCallback(async () => {
    if (!userId) return;
    const client = requireSupabase();
    const { data, error } = await client.from("conversation_members")
      .select("conversation_id, conversations(*)").eq("user_id", userId);
    if (error) { notify(error.message); return; }
    const list = (data || []).map((x: any) => x.conversations).filter(Boolean) as Conversation[];
    const ids = list.map(x => x.id);
    if (ids.length) {
      const [{ data: last }, { data: memberships }, { data: unreadRows, error: unreadError }] = await Promise.all([
        client.from("messages").select("*").in("conversation_id", ids).order("created_at", { ascending: false }),
        client.from("conversation_members").select("conversation_id,user_id").in("conversation_id", ids),
        client.rpc("get_unread_message_counts")
      ]);
      if (unreadError) {
        notify(unreadError.message);
        setUnreadCounts({});
      } else {
        setUnreadCounts(Object.fromEntries((unreadRows || []).map((row: { conversation_id: string; unread_count: number | string }) => [row.conversation_id, Number(row.unread_count)])));
      }
      const byId = new Map<string, Message>();
      (last || []).forEach((m: Message) => { if (!byId.has(m.conversation_id)) byId.set(m.conversation_id, m); });
      const peers = new Map<string, string>();
      (memberships || []).forEach((m: { conversation_id: string; user_id: string }) => {
        if (m.user_id !== userId) peers.set(m.conversation_id, m.user_id);
      });
      list.forEach(c => { c.last_message = byId.get(c.id) || null; c.other_user_id = peers.get(c.id) || null; });
    } else {
      setUnreadCounts({});
    }
    list.sort((a, b) => new Date(b.last_message?.created_at || b.created_at).getTime() - new Date(a.last_message?.created_at || a.created_at).getTime());
    // Refreshing the sidebar must never change the user's current selection.
    // Keeping this callback independent of active prevents stale async refreshes
    // from switching the chat after the user has selected another contact.
    setConversations(list);
  }, [userId, notify]);

  const refreshUnreadCounts = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await requireSupabase().rpc("get_unread_message_counts");
    if (error) { notify(error.message); return; }
    setUnreadCounts(Object.fromEntries((data || []).map((row: { conversation_id: string; unread_count: number | string }) => [row.conversation_id, Number(row.unread_count)])));
  }, [userId, notify]);

  useEffect(() => {
    if (!userId) return;
    void refreshUnreadCounts();
    const interval = window.setInterval(() => { void refreshUnreadCounts(); }, 10000);
    return () => window.clearInterval(interval);
  }, [userId, refreshUnreadCounts]);

  const loadPinnedMessages = useCallback(async (conversationId: string) => {
    const { data, error } = await requireSupabase().from("message_pins")
      .select("message_id").eq("conversation_id", conversationId).order("created_at", { ascending: false });
    if (error) { notify(error.message); return; }
    setPinnedMessageIds((data || []).map((row: { message_id: string }) => row.message_id));
  }, [notify]);

  const addSignedMediaUrls = async (rows: Message[]): Promise<Message[]> => {
    const client = requireSupabase();
    return Promise.all(rows.map(async message => {
      if (!message.media_path) return message;
      const { data, error } = await client.storage.from("chat-media").createSignedUrl(message.media_path, 3600);
      if (error) { console.error("Could not create a private media URL:", error.message); return { ...message, signed_media_url: null }; }
      return { ...message, signed_media_url: data.signedUrl };
    }));
  };

  const scheduleMessageExpiry = useCallback((messageId: string, expiresAt: string) => {
    const existing = messageExpiryTimersRef.current[messageId];
    if (existing) window.clearTimeout(existing);
    const delay = Math.max(0, new Date(expiresAt).getTime() - Date.now());
    messageExpiryTimersRef.current[messageId] = window.setTimeout(() => {
      delete messageExpiryTimersRef.current[messageId];
      setMessages(previous => previous.filter(message => message.id !== messageId));
    }, Math.min(delay, 2147483647));
  }, []);

  useEffect(() => () => {
    Object.values(messageExpiryTimersRef.current).forEach(timer => window.clearTimeout(timer));
    messageExpiryTimersRef.current = {};
  }, []);

  const loadMessages = useCallback(async (conversationId: string) => {
    const client = requireSupabase();
    const { data, error } = await client.from("messages")
      .select("*, sender:profiles!messages_sender_id_fkey(*)")
      .eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(50);
    if (error) { notify(error.message); return; }
    const ids = ((data || []) as Message[]).map(m => m.id);
    const [hidden, views] = await Promise.all([
      client.from("message_hidden").select("message_id").eq("user_id", userId),
      ids.length ? client.from("message_views").select("message_id,expires_at").eq("user_id", userId).in("message_id", ids) : Promise.resolve({ data: [] as Array<{ message_id: string; expires_at: string | null }> })
    ]);
    const hiddenIds = new Set((hidden.data || []).map((x: { message_id: string }) => x.message_id));
    const expiredIds = new Set((views.data || []).filter((x: { expires_at: string | null }) => !!x.expires_at && new Date(x.expires_at).getTime() <= Date.now()).map((x: { message_id: string }) => x.message_id));
    (views.data || []).forEach((view: { message_id: string; expires_at: string | null }) => {
      if (view.expires_at && new Date(view.expires_at).getTime() > Date.now()) scheduleMessageExpiry(view.message_id, view.expires_at);
    });
    const visibleMessages = await addSignedMediaUrls(((data || []) as Message[]).filter(m => !hiddenIds.has(m.id) && !expiredIds.has(m.id)).reverse());
    setMessages(visibleMessages);
    setHasOlderMessages((data || []).length === 50);
    const messageIds = visibleMessages.map(m => m.id);
    if (!messageIds.length) { setMessageReactions({}); return; }
    const { data: reactionRows, error: reactionError } = await client.from("message_reactions").select("message_id,user_id,emoji").in("message_id", messageIds);
    if (reactionError) { notify(reactionError.message); return; }
    const grouped: Record<string, MessageReaction[]> = {};
    (reactionRows || []).forEach((row: { message_id: string; user_id: string; emoji: string }) => {
      const list = grouped[row.message_id] || [];
      let item = list.find(reaction => reaction.emoji === row.emoji);
      if (!item) { item = { emoji: row.emoji, user_ids: [] }; list.push(item); }
      item.user_ids.push(row.user_id);
      grouped[row.message_id] = list;
    });
    setMessageReactions(grouped);
  }, [userId, notify, scheduleMessageExpiry]);

  async function loadOlderMessages() {
    if (!active || !hasOlderMessages || loadingOlderMessages || !messages.length) return;
    const oldest = messages[0];
    const scrollElement = messagesScrollRef.current;
    preserveScrollHeightRef.current = scrollElement?.scrollHeight ?? null;
    setLoadingOlderMessages(true);
    try {
      const client = requireSupabase();
      const { data, error } = await client.from("messages")
        .select("*, sender:profiles!messages_sender_id_fkey(*)")
        .eq("conversation_id", active.id).lt("created_at", oldest.created_at)
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      const ids = ((data || []) as Message[]).map(message => message.id);
      const [hidden, views] = await Promise.all([
        client.from("message_hidden").select("message_id").eq("user_id", userId),
        ids.length ? client.from("message_views").select("message_id,expires_at").eq("user_id", userId).in("message_id", ids) : Promise.resolve({ data: [] as Array<{ message_id: string; expires_at: string }> })
      ]);
      const hiddenIds = new Set((hidden.data || []).map((x: { message_id: string }) => x.message_id));
      const expiredIds = new Set((views.data || []).filter((view: { expires_at: string | null }) => !!view.expires_at && new Date(view.expires_at).getTime() <= Date.now()).map((view: { message_id: string }) => view.message_id));
      (views.data || []).forEach((view: { message_id: string; expires_at: string }) => {
        if (new Date(view.expires_at).getTime() > Date.now()) scheduleMessageExpiry(view.message_id, view.expires_at);
      });
      const older = await addSignedMediaUrls(((data || []) as Message[]).filter(message => !hiddenIds.has(message.id) && !expiredIds.has(message.id)).reverse());
      setHasOlderMessages((data || []).length === 50);
      if (older.length) {
        const ids = older.map(message => message.id);
        const { data: reactions, error: reactionError } = await client.from("message_reactions")
          .select("message_id,user_id,emoji").in("message_id", ids);
        if (reactionError) throw reactionError;
        const additions: Record<string, MessageReaction[]> = {};
        (reactions || []).forEach((row: { message_id: string; user_id: string; emoji: string }) => {
          const list = additions[row.message_id] || [];
          let item = list.find(reaction => reaction.emoji === row.emoji);
          if (!item) { item = { emoji: row.emoji, user_ids: [] }; list.push(item); }
          item.user_ids.push(row.user_id);
          additions[row.message_id] = list;
        });
        setMessageReactions(previous => ({ ...previous, ...additions }));
        setMessages(previous => [...older, ...previous]);
      } else {
        preserveScrollHeightRef.current = null;
      }
    } catch (error) {
      preserveScrollHeightRef.current = null;
      notify(error instanceof Error ? error.message : "Couldn't load older messages.");
    } finally {
      setLoadingOlderMessages(false);
    }
  }

  useEffect(() => {
    const previousHeight = preserveScrollHeightRef.current;
    const element = messagesScrollRef.current;
    if (previousHeight !== null && element) {
      element.scrollTop += element.scrollHeight - previousHeight;
      preserveScrollHeightRef.current = null;
    }
  }, [messages]);

  useEffect(() => {
    if (!isSupabaseConfigured || !db) { setSessionReady(true); return; }
    db.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id || null); setSessionReady(true);
    });
    const { data } = db.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id || null));
    return () => data.subscription.unsubscribe();
  }, [db]);

  useEffect(() => { if (userId) loadProfile(userId); else setProfile(null); }, [userId, loadProfile]);

  useEffect(() => {
    if (!userId) { setOnlineUsers(new Set()); return; }
    const client = requireSupabase();
    const channel = client.channel("chatter-online-users", { config: { presence: { key: userId } } });
    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<{ user_id: string }>();
      const ids = Object.values(state).flat().map(item => item.user_id);
      setOnlineUsers(new Set(ids));
    });
    channel.subscribe(async status => {
      if (status === "SUBSCRIBED") await channel.track({ user_id: userId, online_at: new Date().toISOString() });
    });
    return () => { void channel.untrack(); void client.removeChannel(channel); };
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const client = requireSupabase();
    const updateLastSeen = () => {
      if (document.visibilityState === "visible") void client.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
    };
    updateLastSeen();
    const interval = window.setInterval(updateLastSeen, 60000);
    document.addEventListener("visibilitychange", updateLastSeen);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", updateLastSeen); };
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    loadFriends();
    loadConversations();
    const client = requireSupabase();
    const channel = client.channel(`user-updates-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, () => { loadFriends(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "conversation_members", filter: `user_id=eq.${userId}` }, () => { loadConversations(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, payload => {
        loadConversations();
        const incoming = payload.new as { sender_id?: string; conversation_id?: string };
        if (incoming.sender_id && incoming.sender_id !== userId &&
            (document.visibilityState !== "visible" || active?.id !== incoming.conversation_id)) playSound("notification");
      })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [userId, active?.id, loadFriends, loadConversations]);

  useEffect(() => {
    viewedMessageIdsRef.current.clear();
    setDisappearingMode("12h");
    setDisappearingReady(false);
    if (!userId || !active?.id) return;
    let cancelled = false;
    void requireSupabase().from("conversation_disappearing_settings").select("mode").eq("conversation_id", active.id).maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) notify(error.message);
        setDisappearingMode(data?.mode === "immediate" ? "immediate" : "12h");
        setDisappearingReady(true);
      });
    return () => { cancelled = true; };
  }, [userId, active?.id, notify]);

  useEffect(() => {
    if (!userId || !active?.id) return;
    const client = requireSupabase();
    const channel = client.channel(`conversation-${active.id}`);
    conversationChannelRef.current = channel;
    const refreshReadReceipts = async () => {
      const { data, error } = await client.from("conversation_members").select("user_id,last_read_at").eq("conversation_id", active.id);
      if (!error && data) setMemberReadAt(data as Array<{ user_id: string; last_read_at: string | null }>);
    };
    void refreshReadReceipts();
    void loadPinnedMessages(active.id);
    channel
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const senderId = String(payload?.user_id || "");
        if (!senderId || senderId === userId) return;
        if (typingRemoteTimersRef.current[senderId]) window.clearTimeout(typingRemoteTimersRef.current[senderId]);
        if (payload?.is_typing) {
          setTypingUsers(prev => ({ ...prev, [senderId]: String(payload.display_name || "Someone") }));
          typingRemoteTimersRef.current[senderId] = window.setTimeout(() => {
            setTypingUsers(prev => { const next = { ...prev }; delete next[senderId]; return next; });
            delete typingRemoteTimersRef.current[senderId];
          }, 2600);
        } else {
          setTypingUsers(prev => { const next = { ...prev }; delete next[senderId]; return next; });
          delete typingRemoteTimersRef.current[senderId];
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${active.id}` }, () => { void refreshReadReceipts(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "conversation_disappearing_settings", filter: `conversation_id=eq.${active.id}` }, payload => {
        const nextMode = (payload.new as { mode?: string } | undefined)?.mode;
        setDisappearingMode(nextMode === "immediate" ? "immediate" : "12h");
        viewedMessageIdsRef.current.clear();
      })
      .on("broadcast", { event: "read_receipt" }, () => { void refreshReadReceipts(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, payload => {
        const reaction = (payload.new || payload.old) as { message_id?: string; user_id?: string } | undefined;
        const targetMessage = messages.find(message => message.id === reaction?.message_id);
        if (reaction?.user_id && reaction.user_id !== userId && targetMessage?.sender_id === userId) playSound("reaction");
        void loadMessages(active.id);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "message_pins", filter: `conversation_id=eq.${active.id}` }, () => { void loadPinnedMessages(active.id); })
      .on("postgres_changes", {
        event: "*", schema: "public", table: "messages",
        filter: `conversation_id=eq.${active.id}`
      }, () => {
        void loadMessages(active.id);
        void loadConversations();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void loadMessages(active.id);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          notify("Live updates disconnected. Reconnecting…");
        }
      });
    return () => {
      conversationChannelRef.current = null;
      Object.values(typingRemoteTimersRef.current).forEach(timer => window.clearTimeout(timer));
      typingRemoteTimersRef.current = {};
      setTypingUsers({});
      setMemberReadAt([]);
      setReactionPickerFor(null);
      setMessageReactions({});
      setPinnedMessageIds([]);
      if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
      void client.removeChannel(channel);
    };
  }, [userId, active?.id, loadMessages, loadConversations, loadPinnedMessages, notify]);

  useEffect(() => { if (active) loadMessages(active.id); }, [active?.id, loadMessages]);
  useEffect(() => {
    if (!active?.id || !userId) return;
    const conversationId = active.id;
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void markConversationLeft(conversationId);
      } else {
        viewedMessageIdsRef.current.clear();
        void loadMessages(conversationId);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [active?.id, userId, loadMessages]);

  const latestVisibleMessageId = messages.length ? messages[messages.length - 1].id : null;
  useEffect(() => {
    if (!active?.id || !userId || document.visibilityState !== "visible") return;
    let cancelled = false;
    const markRead = async () => {
      const readAt = new Date().toISOString();
      const { error } = await requireSupabase().from("conversation_members")
        .update({ last_read_at: readAt })
        .eq("conversation_id", active.id).eq("user_id", userId);
      if (error) { notify(error.message); return; }
      if (cancelled) return;
      const channel = conversationChannelRef.current;
      if (channel) {
        void channel.send({ type: "broadcast", event: "read_receipt", payload: { user_id: userId, last_read_at: readAt, latest_message_id: latestVisibleMessageId } });
      }
    };
    void markRead();
    return () => { cancelled = true; };
  }, [active?.id, userId, latestVisibleMessageId, notify]);
  useEffect(() => {
    if (!userId || !active?.id || !disappearingReady || !messages.length) return;
    const root = messagesScrollRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.15) return;
        const messageId = (entry.target as HTMLElement).dataset.messageId;
        if (!messageId || viewedMessageIdsRef.current.has(messageId)) return;
        viewedMessageIdsRef.current.add(messageId);
        const write: Promise<void> = (async () => {
          try {
            const { error } = await requireSupabase().rpc("mark_message_viewed", { p_message_id: messageId });
            if (error) { viewedMessageIdsRef.current.delete(messageId); notify(error.message); }
          } catch (error) {
            viewedMessageIdsRef.current.delete(messageId);
            notify(error instanceof Error ? error.message : "Could not record message view.");
          }
        })();
        pendingMessageViewWritesRef.current.add(write);
        void write.finally(() => pendingMessageViewWritesRef.current.delete(write));
      });
    }, { root, threshold: [0.15] });
    messages.forEach(message => {
      if (message.sender_id === userId) return;
      const element = document.getElementById(`message-${message.id}`);
      if (element) { element.dataset.messageId = message.id; observer.observe(element); }
    });
    return () => observer.disconnect();
  }, [messages, userId, active?.id, disappearingMode, disappearingReady, notify, scheduleMessageExpiry]);

  async function updateDisappearingMode(mode: "immediate" | "12h") {
    if (!active || mode === disappearingMode) return;
    const { error } = await requireSupabase().rpc("set_disappearing_mode", { p_conversation_id: active.id, p_mode: mode });
    if (error) { notify(error.message); return; }
    setDisappearingMode(mode);
    viewedMessageIdsRef.current.clear();
    notify(mode === "immediate" ? "After Viewing is now active for everyone in this chat." : "12 Hours After Viewing is now active for everyone. Unread messages expire after 48 hours.");
  }

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const friendMap = useMemo(() => new Map(friends.map(p => [p.id, p])), [friends]);
  const otherPerson = (c: Conversation) => friends.find(p => p.id === c.other_user_id) || null;
  const conversationTitle = (c: Conversation) => c.type === "group" ? c.name || "Untitled group" : otherPerson(c)?.display_name || "Direct message";

  async function markConversationLeft(conversationId: string) {
    // Flush view receipts first so a quick exit cannot overtake the final viewed message.
    while (pendingMessageViewWritesRef.current.size) {
      await Promise.all([...pendingMessageViewWritesRef.current]);
    }
    const { error } = await requireSupabase().rpc("mark_conversation_left", { p_conversation_id: conversationId });
    if (error) console.error("Could not start disappearing-message expiry:", error.message);
  }

  async function openConversation(c: Conversation) {
    const reopeningSameConversation = active?.id === c.id;
    if (active?.id && active.id !== c.id) await markConversationLeft(active.id);
    setActive(c); setMobileChat(true); setMenuMessage(null); setReplyTo(null);
    if (reopeningSameConversation) void loadMessages(c.id);
    setUnreadCounts(previous => ({ ...previous, [c.id]: 0 }));
    await requireSupabase().from("conversation_members").update({ last_read_at: new Date().toISOString() })
      .eq("conversation_id", c.id).eq("user_id", userId);
    void loadConversations();
  }

  async function startDM(friend: Profile) {
    const { data, error } = await requireSupabase().rpc("get_or_create_dm", { other_user: friend.id });
    if (error) { notify(error.message); return; }
    const { data: conversation, error: conversationError } = await requireSupabase()
      .from("conversations").select("*").eq("id", data).single();
    if (conversationError) { notify(conversationError.message); return; }
    const selected = { ...(conversation as Conversation), other_user_id: friend.id };
    if (active?.id && active.id !== selected.id) await markConversationLeft(active.id);
    setActive(selected);
    setMobileChat(true);
    void loadConversations();
  }

  async function searchPeople(e?: FormEvent) {
    e?.preventDefault();
    if (!friendSearch.trim()) return;
    const { data, error } = await requireSupabase().rpc("search_profiles", { term: friendSearch.trim() });
    if (error) { notify(error.message); return; }
    setPeople((data || []).filter((p: Profile) => p.id !== userId) as Profile[]);
  }

  async function sendFriendRequest(p: Profile) {
    const { data: existing } = await requireSupabase().from("friendships").select("*")
      .or(`and(requester_id.eq.${userId},addressee_id.eq.${p.id}),and(requester_id.eq.${p.id},addressee_id.eq.${userId})`).maybeSingle();
    if (existing) { notify(existing.status === "accepted" ? "You are already friends." : "A request already exists."); return; }
    const { error } = await requireSupabase().from("friendships").insert({ requester_id: userId, addressee_id: p.id, status: "pending" });
    notify(error ? error.message : `Request sent to ${p.display_name}.`);
  }

  async function respondRequest(r: Friendship, status: "accepted" | "declined") {
    const { error } = await requireSupabase().from("friendships").update({ status }).eq("id", r.id);
    if (error) notify(error.message); else { notify(status === "accepted" ? "Friend request accepted." : "Request declined."); loadFriends(); }
  }

  async function createGroup(e: FormEvent) {
    e.preventDefault();
    const name = groupName.trim();
    if (!name) { notify("Enter a group name."); return; }
    if (!userId) { notify("Please sign in again to create a group."); return; }
    setBusy(true);
    try {
      const { data: conversationId, error } = await requireSupabase().rpc("create_group", {
        p_name: name,
        p_member_ids: groupMembers
      });
      if (error) throw error;
      const { data: created, error: fetchError } = await requireSupabase()
        .from("conversations").select("*").eq("id", conversationId).single();
      if (fetchError) throw fetchError;
      setGroupOpen(false);
      setGroupName("");
      setGroupMembers([]);
      await loadConversations();
      setActive(created as Conversation);
      setMobileChat(true);
      notify("Group created successfully.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not create group. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function loadGroupMembers(conversationId: string) {
    const { data, error } = await requireSupabase().rpc("get_group_members", { p_conversation_id: conversationId });
    if (error) { notify(error.message); return; }
    setGroupRoster((data || []) as GroupMember[]);
  }

  async function openGroupDetails() {
    if (!active || active.type !== "group") return;
    setGroupEditName(active.name || "");
    setGroupAddMembers([]);
    setGroupDetailsOpen(true);
    await loadGroupMembers(active.id);
  }

  async function renameCurrentGroup(e: FormEvent) {
    e.preventDefault();
    if (!active || active.type !== "group") return;
    const name = groupEditName.trim();
    if (!name) { notify("Group name cannot be empty."); return; }
    setBusy(true);
    try {
      const { error } = await requireSupabase().rpc("rename_group", { p_conversation_id: active.id, p_name: name });
      if (error) throw error;
      setActive(prev => prev?.id === active.id ? { ...prev, name } : prev);
      await loadConversations();
      notify("Group name updated.");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not rename group."); }
    finally { setBusy(false); }
  }

  async function addMembersToGroup() {
    if (!active || active.type !== "group" || !groupAddMembers.length) return;
    setBusy(true);
    try {
      const { data, error } = await requireSupabase().rpc("add_group_members", {
        p_conversation_id: active.id, p_member_ids: groupAddMembers
      });
      if (error) throw error;
      setGroupAddMembers([]);
      await loadGroupMembers(active.id);
      await loadConversations();
      notify(`${data || 0} member(s) added.`);
    } catch (e) { notify(e instanceof Error ? e.message : "Could not add members."); }
    finally { setBusy(false); }
  }

  async function removeGroupMember(member: GroupMember) {
    if (!active || active.type !== "group" || !window.confirm(`Remove ${member.display_name} from this group?`)) return;
    setBusy(true);
    try {
      const { error } = await requireSupabase().rpc("remove_group_member", {
        p_conversation_id: active.id, p_member_id: member.user_id
      });
      if (error) throw error;
      await loadGroupMembers(active.id);
      await loadConversations();
      notify(`${member.display_name} removed.`);
    } catch (e) { notify(e instanceof Error ? e.message : "Could not remove member."); }
    finally { setBusy(false); }
  }

  async function changeGroupRole(member: GroupMember, role: "admin" | "member") {
    if (!active || active.type !== "group") return;
    setBusy(true);
    try {
      const { error } = await requireSupabase().rpc("set_group_member_role", {
        p_conversation_id: active.id, p_member_id: member.user_id, p_role: role
      });
      if (error) throw error;
      await loadGroupMembers(active.id);
      notify(role === "admin" ? `${member.display_name} is now an admin.` : `${member.display_name} is now a member.`);
    } catch (e) { notify(e instanceof Error ? e.message : "Could not change member role."); }
    finally { setBusy(false); }
  }

  async function leaveCurrentGroup() {
    if (!active || active.type !== "group" || !window.confirm("Leave this group? You will stop receiving its messages.")) return;
    setBusy(true);
    try {
      const id = active.id;
      await markConversationLeft(id);
      const { error } = await requireSupabase().rpc("leave_group", { p_conversation_id: id });
      if (error) throw error;
      setGroupDetailsOpen(false); setActive(null); setMessages([]);
      await loadConversations();
      setMobileChat(false);
      notify("You left the group.");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not leave group."); }
    finally { setBusy(false); }
  }

  async function deleteCurrentGroup() {
    if (!active || active.type !== "group" || !window.confirm("Permanently delete this group and all its messages for every member? This cannot be undone.")) return;
    setBusy(true);
    try {
      const id = active.id;
      const { error } = await requireSupabase().rpc("delete_group", { p_conversation_id: id });
      if (error) throw error;
      setGroupDetailsOpen(false); setActive(null); setMessages([]);
      await loadConversations();
      setMobileChat(false);
      notify("Group deleted.");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not delete group."); }
    finally { setBusy(false); }
  }

  function sendTyping(isTyping: boolean) {
    const channel = conversationChannelRef.current;
    if (!channel || !userId) return;
    void channel.send({ type: "broadcast", event: "typing", payload: { user_id: userId, display_name: profile?.display_name || "Someone", is_typing: isTyping } });
  }

  function handleComposerChange(value: string) {
    setComposer(value);
    if (!value.trim()) { sendTyping(false); return; }
    const now = Date.now();
    if (now - typingLastSentRef.current > 1200) { typingLastSentRef.current = now; sendTyping(true); }
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = window.setTimeout(() => sendTyping(false), 1800);
  }

  async function startVoiceRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      notify("Voice recording is not supported in this browser.");
      return;
    }
    if (file) { notify("Send or remove the current attachment first."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordingChunksRef.current = [];
      recorder.ondataavailable = event => { if (event.data.size) recordingChunksRef.current.push(event.data); };
      recorder.onerror = () => { stream.getTracks().forEach(track => track.stop()); setIsRecording(false); notify("Recording failed."); };
      recorder.onstop = () => {
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        stream.getTracks().forEach(track => track.stop());
        if (blob.size) {
          const extension = (recorder.mimeType || "").includes("mp4") ? "m4a" : "webm";
          setFile(new File([blob], `voice-message-${Date.now()}.${extension}`, { type: blob.type || "audio/webm" }));
        }
        setIsRecording(false);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (error) {
      notify(error instanceof Error && error.name === "NotAllowedError" ? "Allow microphone access to record a voice message." : "Could not start recording.");
    }
  }

  function stopVoiceRecording() {
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
  }

  async function loadStatuses() {
    const client = requireSupabase();
    const { data, error } = await client.from("status_updates").select("*, profile:profiles!status_updates_user_id_fkey(*)").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
    if (error) { notify(error.message); return; }
    const rows = await Promise.all((data || []).map(async (row: any) => {
      const [{ data: seen }, { count }] = await Promise.all([
        client.from("status_views").select("viewer_id").eq("status_id", row.id).eq("viewer_id", userId).maybeSingle(),
        client.from("status_views").select("*", { count: "exact", head: true }).eq("status_id", row.id)
      ]);
      const signed = row.media_path ? await client.storage.from("status-media").createSignedUrl(row.media_path, 1800) : null;
      return { ...row, viewed: !!seen, view_count: count || 0, media_url: signed?.data?.signedUrl || null };
    }));
    setStatusRows(rows);
  }
  async function openStatuses() { setStatusOpen(true); await loadStatuses(); }
  async function postStatus(e: FormEvent) {
    e.preventDefault();
    if (!statusText.trim() && !statusFile) return;
    setBusy(true);
    try {
      let media_path: string | null = null;
      if (statusFile) {
        if (!statusFile.type.startsWith("image/") && !statusFile.type.startsWith("video/")) throw new Error("Choose an image or video.");
        if (statusFile.size > 25 * 1024 * 1024) throw new Error("Status media must be 25 MB or smaller.");
        media_path = `${userId}/${crypto.randomUUID()}-${statusFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error } = await requireSupabase().storage.from("status-media").upload(media_path, statusFile);
        if (error) throw error;
      }
      const { error } = await requireSupabase().from("status_updates").insert({ user_id: userId, content: statusText.trim() || null, media_path, media_type: statusFile?.type || null });
      if (error) throw error;
      setStatusText(""); setStatusFile(null); await loadStatuses(); notify("Status posted for 24 hours!");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not post status."); }
    finally { setBusy(false); }
  }
  async function viewStatus(status: any) {
    setViewingStatusId(status.id); setStatusViewers([]);
    if (status.user_id !== userId) {
      const { error } = await requireSupabase().from("status_views").upsert({ status_id: status.id, viewer_id: userId }, { onConflict: "status_id,viewer_id", ignoreDuplicates: true });
      if (error) notify(error.message);
      await loadStatuses();
    } else {
      const { data, error } = await requireSupabase().from("status_views").select("viewer_id,viewed_at,profile:profiles!status_views_viewer_id_fkey(*)").eq("status_id", status.id).order("viewed_at", { ascending: false });
      if (error) notify(error.message); else setStatusViewers(data || []);
    }
  }
  async function deleteStatus(statusId: string) {
    const { error } = await requireSupabase().from("status_updates").delete().eq("id", statusId);
    if (error) { notify(error.message); return; }
    setViewingStatusId(null); await loadStatuses(); notify("Status deleted.");
  }

  async function sendMessage(e?: FormEvent) {
    e?.preventDefault(); if (!active || (!composer.trim() && !file)) return;
    setBusy(true);
    try {
      let media_url: string | null = null, media_path: string | null = null, media_type: string | null = null;
      if (file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${userId}/${crypto.randomUUID()}-${safeName}`;
        const { error } = await requireSupabase().storage.from("chat-media").upload(path, file);
        if (error) throw error;
        media_path = path;
        media_url = requireSupabase().storage.from("chat-media").getPublicUrl(path).data.publicUrl;
        media_type = file.type;
      }
      const { error } = await requireSupabase().from("messages").insert({
        conversation_id: active.id, sender_id: userId, content: composer.trim() || null, media_url, media_path, media_type, reply_to_id: replyTo?.id || null
      });
      if (error) throw error;
      playSound("sent");
      sendTyping(false);
      setComposer(""); setReplyTo(null); setFile(null); if (fileRef.current) fileRef.current.value = "";
      await loadMessages(active.id); await loadConversations();
    } catch (e) { notify(e instanceof Error ? e.message : "Message could not be sent."); }
    finally { setBusy(false); }
  }

  function beginEdit(message: Message) {
    if (message.sender_id !== userId || message.deleted_for_everyone || !message.content) return;
    setEditingMessageId(message.id);
    setEditDraft(message.content);
    setMenuMessage(null);
    setReplyTo(null);
  }

  function cancelEdit() {
    setEditingMessageId(null);
    setEditDraft("");
  }

  async function saveEdit(message: Message) {
    const content = editDraft.trim();
    if (!content) { notify("A message cannot be empty."); return; }
    if (content === message.content) { cancelEdit(); return; }
    setBusy(true);
    try {
      const { data, error } = await requireSupabase().from("messages")
        .update({ content, edited_at: new Date().toISOString() })
        .eq("id", message.id).eq("sender_id", userId).eq("deleted_for_everyone", false)
        .select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This message can no longer be edited.");
      cancelEdit();
      await loadMessages(message.conversation_id);
      await loadConversations();
      notify("Message edited.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not edit message.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleReaction(message: Message, emoji: string) {
    if (!userId) return;
    const current = (messageReactions[message.id] || []).find(item => item.emoji === emoji);
    const alreadyReacted = !!current?.user_ids.includes(userId);
    const client = requireSupabase();
    const result = alreadyReacted
      ? await client.from("message_reactions").delete().eq("message_id", message.id).eq("user_id", userId)
      : await client.from("message_reactions").upsert({ message_id: message.id, user_id: userId, emoji }, { onConflict: "message_id,user_id" });
    if (result.error) { notify(result.error.message); return; }
    if (!alreadyReacted) playSound("reaction");
    setReactionPickerFor(null);
    await loadMessages(message.conversation_id);
  }

  async function forwardMessage() {
    if (!forwardingMessage || !forwardTargetId || !userId) return;
    if (forwardingMessage.deleted_for_everyone) { notify("Deleted messages cannot be forwarded."); return; }
    setBusy(true);
    try {
      const { error } = await requireSupabase().from("messages").insert({
        conversation_id: forwardTargetId,
        sender_id: userId,
        content: forwardingMessage.content,
        media_url: forwardingMessage.media_url,
        media_path: forwardingMessage.media_path,
        media_type: forwardingMessage.media_type,
        forwarded_from: forwardingMessage.id
      });
      if (error) throw error;
      const target = conversations.find(c => c.id === forwardTargetId);
      setForwardingMessage(null);
      setForwardTargetId("");
      await loadConversations();
      if (target) await openConversation(target);
      notify("Message forwarded.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not forward message.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePinnedMessage(message: Message) {
    if (!active || !userId) return;
    const isPinned = pinnedMessageIds.includes(message.id);
    const result = isPinned
      ? await requireSupabase().from("message_pins").delete().eq("message_id", message.id).eq("conversation_id", active.id)
      : await requireSupabase().from("message_pins").insert({ message_id: message.id, conversation_id: active.id, pinned_by: userId });
    if (result.error) { notify(result.error.message); return; }
    setMenuMessage(null);
    await loadPinnedMessages(active.id);
    notify(isPinned ? "Message unpinned." : "Message pinned for everyone.");
  }

  function jumpToMessage(messageId: string) {
    document.getElementById(`message-${messageId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function deleteForMe(m: Message) {
    const { error } = await requireSupabase().from("message_hidden").insert({ message_id: m.id, user_id: userId });
    if (error) notify(error.message); else { setMessages(prev => prev.filter(x => x.id !== m.id)); setMenuMessage(null); }
  }
  async function deleteForEveryone(m: Message) {
    if (!window.confirm("Delete this message for everyone in the conversation?")) return;
    const { error } = await requireSupabase().from("messages").update({
      deleted_for_everyone: true, content: null, media_url: null, media_type: null
    }).eq("id", m.id).eq("sender_id", userId);
    if (error) notify(error.message); else { await loadMessages(m.conversation_id); setMenuMessage(null); }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault(); if (!profile) return;
    setBusy(true);
    try {
      const patch: Partial<Profile> = { display_name: profileName.trim(), username: profileUsername.trim().toLowerCase() };
      if (profileFile) {
        const path = `${userId}/${crypto.randomUUID()}-${profileFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error } = await requireSupabase().storage.from("avatars").upload(path, profileFile);
        if (error) throw error;
        patch.avatar_url = requireSupabase().storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      const { data, error } = await requireSupabase().from("profiles").update(patch).eq("id", userId).select("*").single();
      if (error) throw error;
      setProfile(data as Profile); setProfileOpen(false); notify("Profile updated.");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not save profile."); }
    finally { setBusy(false); }
  }

  async function signOut() { sendTyping(false); if (active?.id) await markConversationLeft(active.id); await requireSupabase().auth.signOut(); setActive(null); setConversations([]); setMessages([]); }

  if (!sessionReady) return <div className="loading-screen"><img className="loading-mascot" src="/oye-sun-mascot.svg" alt="" /><b>Oye Sun!</b><span>Apna adda saj raha hai…</span></div>;
  if (!isSupabaseConfigured) return <SetupScreen />;
  if (!userId || !profile) return <AuthScreen />;

  const filteredConversations = conversations.filter(c => conversationTitle(c).toLowerCase().includes(search.toLowerCase()));
  const filteredFriends = friends.filter(p => `${p.display_name} ${p.username}`.toLowerCase().includes(search.toLowerCase()));

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><img className="brand-mark-art" src="/oye-sun-mark.svg" alt="" /><span>Oye Sun!</span></div>
      <div className="topbar-actions">
        <button className="theme-toggle" type="button" onClick={() => setTheme(value => value === "dark" ? "light" : "dark")} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}<span>{theme === "dark" ? "Light" : "Dark"}</span></button>
        <button className="button secondary status-action" type="button" onClick={() => void openStatuses()} aria-label="Open Status"><Eye size={16} /><span>Status</span></button>
        <button className="button secondary desktop" onClick={() => setGroupOpen(true)}><Plus size={16} /> Naya adda</button>
        <button className="icon-button mobile-group-action" type="button" onClick={() => setGroupOpen(true)} aria-label="Naya adda" title="Create group"><Plus size={18} /></button>
        <button className="profile-chip" onClick={() => setProfileOpen(true)}><Avatar profile={profile} size="sm" /><span>{profile.display_name}</span><ChevronDown size={14} /></button>
      </div>
    </header>
    <div className="workspace">
      <aside className={`sidebar ${mobileChat ? "mobile-hidden" : ""} ${sidebarOpen ? "" : "sidebar-collapsed"}`}>
        <div className="sidebar-intro"><div><h2>Apna adda</h2></div><button type="button" className="sidebar-add" onClick={() => setFriendOpen(true)} aria-label="Find people" title="Find people"><UserPlus size={17} /></button></div>
        <div className="search-wrap"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Kisko dhoondhna hai?…" /></div>
        <nav className="tabs">
          <button className={tab === "chats" ? "selected" : ""} onClick={() => setTab("chats")}><MessageCircle size={16} /> Gappe</button>
          <button className={tab === "friends" ? "selected" : ""} onClick={() => setTab("friends")}><Users size={16} /> Apne log</button>
          <button className={tab === "requests" ? "selected" : ""} onClick={() => setTab("requests")}><Bell size={16} /> Requests{requests.length > 0 && <i className="count">{requests.length}</i>}</button>
        </nav>
        <div className="list-heading"><span>{tab === "chats" ? "RECENT CHATS" : tab === "friends" ? "YOUR FRIENDS" : "PENDING REQUESTS"}</span>{tab !== "requests" && <button onClick={() => tab === "friends" ? setFriendOpen(true) : setFriendOpen(true)}><Plus size={15} /> Jodo</button>}</div>
        <div className="list-scroll">
          {tab === "chats" && (filteredConversations.length ? filteredConversations.map(c => {
            const p = otherPerson(c), last = c.last_message;
            return <button key={c.id} className={`conversation-row ${active?.id === c.id ? "active" : ""}`} onClick={() => openConversation(c)}>
              {c.type === "group" ? <span className="group-avatar"><Users size={18} /></span> : <Avatar profile={p} online={!!p && onlineUsers.has(p.id)} />}
              <span className="conversation-copy"><span className="row-title">{conversationTitle(c)}</span><span className="row-preview">{last?.deleted_for_everyone ? "Message deleted" : last?.content || (last?.media_url ? "Shared an attachment" : "Start a conversation")}</span></span>
              <span className="row-time">{dateLabel(last?.created_at || c.created_at)}</span>
              {(c.id !== active?.id && (unreadCounts[c.id] || 0) > 0) && <span className="unread-badge" aria-label={`${unreadCounts[c.id]} unread messages`}>{unreadCounts[c.id] > 99 ? "99+" : unreadCounts[c.id]}</span>}
            </button>;
          }) : <Empty title="No conversations yet" text="Find a friend and say hello." action="Apne log dhoondo" onClick={() => setFriendOpen(true)} />)}
          {tab === "friends" && (filteredFriends.length ? filteredFriends.map(p => <div className="friend-row" key={p.id}><Avatar profile={p} online={onlineUsers.has(p.id)} /><span className="friend-copy"><b>{p.display_name}</b><small>{onlineUsers.has(p.id) ? "Online" : lastSeenLabel(p.last_seen_at)}</small></span><button className="icon-button" title="Message" onClick={() => startDM(p)}><MessageCircle size={17} /></button></div>) : <Empty title="No friends found" text="Search for people by username or email." action="Find people" onClick={() => setFriendOpen(true)} />)}
          {tab === "requests" && (requests.length ? requests.map(r => <div className="request-row" key={r.id}><Avatar profile={r.requester} /><span className="friend-copy"><b>{r.requester?.display_name || "New friend"}</b><small>@{r.requester?.username || "user"}</small></span><button className="icon-button accept" onClick={() => respondRequest(r, "accepted")} title="Accept"><Check size={17} /></button><button className="icon-button decline" onClick={() => respondRequest(r, "declined")} title="Decline"><X size={17} /></button></div>) : <Empty title="You're all caught up" text="New friend requests will show up here." />)}
        </div>
        <div className="sidebar-footer"><button className="my-profile" onClick={() => setProfileOpen(true)}><Avatar profile={profile} /><span><b>{profile.display_name}</b><small>@{profile.username}</small></span></button><button className="icon-button" title="Sign out" onClick={signOut}><LogOut size={17} /></button></div>
      </aside>
      <main className={`chat-panel ${mobileChat ? "mobile-visible" : ""}`}>
        {active ? <>
          <div className="chat-header">
            <button className="icon-button mobile-back" onClick={() => { void markConversationLeft(active.id); setMobileChat(false); }}><ArrowLeft size={18} /></button>
            {active.type === "group" ? <span className="group-avatar"><Users size={18} /></span> : <Avatar profile={otherPerson(active)} online={!!otherPerson(active) && onlineUsers.has(otherPerson(active)!.id)} />}
            <div className="chat-heading"><b>{conversationTitle(active)}</b><small className={Object.keys(typingUsers).length ? "presence-typing" : active.type === "group" ? "presence-group" : (otherPerson(active) && onlineUsers.has(otherPerson(active)!.id) ? "presence-online" : "presence-offline")}>{Object.keys(typingUsers).length ? <><i />{`${Object.values(typingUsers).join(", ")} ${Object.keys(typingUsers).length === 1 ? "is" : "are"} typing…`}</> : active.type === "group" ? <><i />Group conversation</> : (otherPerson(active) && onlineUsers.has(otherPerson(active)!.id) ? <><i />Online</> : <><i />{lastSeenLabel(otherPerson(active)?.last_seen_at)}</>)}</small></div>
            <div id="oye-call-control-slot" className="oye-call-slot" />
            <label className="disappearing-control" title="Disappearing messages"><Clock size={16} /><select aria-label="Disappearing messages" value={disappearingMode} onChange={event => void updateDisappearingMode(event.target.value as "immediate" | "12h")}><option value="12h">12 Hours After Viewing · Default</option><option value="immediate">After Viewing</option></select></label>
            <button className="icon-button" title="Search messages" aria-label="Search messages" onClick={() => { setMessageSearchOpen(open => !open); setMessageSearchQuery(""); setMessageSearchIndex(0); }}><Search size={18} /></button>
            <button className="icon-button" title="Conversation details" onClick={() => active.type === "group" ? void openGroupDetails() : notify("This is a private direct conversation.")}><MoreHorizontal size={20} /></button>
          </div>
          {messageSearchOpen && <div className="message-search-bar">
            <Search size={16} />
            <input autoFocus value={messageSearchQuery} onChange={event => setMessageSearchQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); moveMessageSearch(event.shiftKey ? -1 : 1); } if (event.key === "Escape") { setMessageSearchOpen(false); setMessageSearchQuery(""); } }} placeholder="Search in this conversation…" aria-label="Search in this conversation" />
            <span className="message-search-count">{messageSearchQuery.trim() ? (messageSearchResults.length ? `${messageSearchIndex + 1}/${messageSearchResults.length}` : "0 found") : "Type to search"}</span>
            <button type="button" className="icon-button" title="Previous match" aria-label="Previous match" disabled={!messageSearchResults.length} onClick={() => moveMessageSearch(-1)}><ChevronDown size={16} className="search-prev" /></button>
            <button type="button" className="icon-button" title="Next match" aria-label="Next match" disabled={!messageSearchResults.length} onClick={() => moveMessageSearch(1)}><ChevronDown size={16} /></button>
            <button type="button" className="icon-button" title="Close search" aria-label="Close search" onClick={() => { setMessageSearchOpen(false); setMessageSearchQuery(""); }}><X size={16} /></button>
          </div>}
          {pinnedMessageIds.length > 0 && (() => { const pinned = messages.find(message => message.id === pinnedMessageIds[0]); return <button type="button" className="pinned-banner" onClick={() => pinned && jumpToMessage(pinned.id)}><span><Pin size={15} /> Pinned message</span><b>{pinned ? (pinned.deleted_for_everyone ? "This message was deleted" : pinned.content || (pinned.media_type?.startsWith("audio/") ? "Voice message" : pinned.media_url ? "Attachment" : "Message")) : "Pinned earlier in this conversation"}</b><small>{pinnedMessageIds.length} pinned</small></button>; })()}
          <div className="messages-scroll" ref={messagesScrollRef}>
            {hasOlderMessages && <div className="older-messages-control"><button type="button" className="button secondary small" onClick={() => void loadOlderMessages()} disabled={loadingOlderMessages}>{loadingOlderMessages ? "Loading older messages…" : "Load older messages"}</button></div>}
            {messages.length === 0 ? <div className="empty-chat"><b>No messages yet</b><p>Send a message to get the conversation started.</p></div> : messages.map(m => {
              if (m.is_system) return <div className="message-system-notice" id={`message-${m.id}`} key={m.id}><span>{m.content}</span></div>;
               const mine = m.sender_id === userId;
              const readMembers = memberReadAt.filter(member => member.user_id !== userId && member.last_read_at && new Date(member.last_read_at).getTime() >= new Date(m.created_at).getTime());
              const receipt = active.type === "group" ? (readMembers.length ? `Seen by ${readMembers.length}` : "Sent") : (readMembers.length ? "Seen" : "Sent");
              return <div className={`message-line ${mine ? "mine" : ""} ${reactionPickerFor === m.id || menuMessage === m.id ? "has-open-actions" : ""} ${messageSearchResults.some(result => result.id === m.id) ? "message-search-match" : ""} ${messageSearchResults[messageSearchIndex]?.id === m.id && messageSearchOpen ? "message-search-current" : ""}`} id={`message-${m.id}`} key={m.id}>
                {!mine && <Avatar profile={m.sender} size="sm" />}
                <div className="message-content">
                  <div className="message-meta"><span>{mine ? "You" : m.sender?.display_name || "Friend"}</span><time>{time(m.created_at)}{m.edited_at && <span className="message-edited"> · Edited</span>}{mine && <span className="message-receipt"> · {receipt}</span>}</time></div>
                  <div className="message-with-menu">
                    <div className={`bubble ${mine ? "mine" : ""} ${m.deleted_for_everyone ? "bubble-deleted" : ""}`} onPointerDown={e => startMessagePointer(e, m)} onPointerMove={moveMessagePointer} onPointerUp={endMessagePointer} onPointerCancel={() => { clearMessageHold(); messagePointerStartRef.current = null; }}>
                      {editingMessageId === m.id ? <div className="message-edit-form">
                        <textarea className="message-edit-input" value={editDraft} onChange={e => setEditDraft(e.target.value)} rows={3} autoFocus aria-label="Edit message" />
                        <div className="message-edit-actions">
                          <button type="button" className="button secondary small" onClick={cancelEdit} disabled={busy}>Cancel</button>
                          <button type="button" className="button primary small" onClick={() => void saveEdit(m)} disabled={busy || !editDraft.trim()}>{busy ? "Saving…" : "Save"}</button>
                        </div>
                      </div> : <>
                        {m.forwarded_from && <div className="forwarded-message-context"><span className="forwarded-context-icon"><Forward size={13} /></span><span><b>Forwarded message</b><small>Shared from another conversation</small></span></div>}
                        {m.reply_to_id && (() => { const original = messages.find(item => item.id === m.reply_to_id); return <div className="reply-quote"><b>{original ? (original.sender_id === userId ? "You" : original.sender?.display_name || "Message") : "Replied message"}</b><span>{original ? (original.deleted_for_everyone ? "This message was deleted" : original.content || (original.media_url ? "Attachment" : "Message")) : "Original message unavailable"}</span></div>; })()}
                        {m.deleted_for_everyone ? <i className="deleted">This message was deleted</i> : <>
                          {(m.signed_media_url || (!m.media_path ? m.media_url : null)) && (m.media_type?.startsWith("audio/") ? <AudioMessagePlayer src={m.signed_media_url || m.media_url || ""} mine={mine} /> : m.media_type?.startsWith("video/") ? <video controls src={m.signed_media_url || m.media_url || undefined} className="message-media" /> : <a href={m.signed_media_url || m.media_url || undefined} target="_blank" rel="noreferrer"><img src={m.signed_media_url || m.media_url || undefined} className="message-media" alt="Shared media" /></a>)}
                          {m.content && <p>{m.content}</p>}
                        </>}
                      </>}
                    </div>
                    <div className="message-actions">
                      <button className="icon-button tiny-button" title="Add reaction" onClick={() => { setReactionPickerFor(reactionPickerFor === m.id ? null : m.id); setMenuMessage(null); }}><Smile size={15} /></button>
                      <button className="icon-button tiny-button" onClick={() => setMenuMessage(menuMessage === m.id ? null : m.id)}><MoreHorizontal size={15} /></button>
                      {reactionPickerFor === m.id && <div className="reaction-picker">{REACTION_EMOJIS.map(emoji => <button type="button" key={emoji} onClick={() => void toggleReaction(m, emoji)} aria-label={`React ${emoji}`}>{emoji}</button>)}</div>}
                      {menuMessage === m.id && <div className="message-menu">
                        {!m.deleted_for_everyone && <button onClick={() => void togglePinnedMessage(m)}><Pin size={14} /> {pinnedMessageIds.includes(m.id) ? "Unpin message" : "Pin message"}</button> }
                        <button onClick={() => { setForwardingMessage(m); setForwardTargetId(""); setMenuMessage(null); }} disabled={m.deleted_for_everyone}><Forward size={14} /> Forward</button>
                        <button onClick={() => { setReplyTo(m); setMenuMessage(null); }}><Reply size={14} /> Reply</button>
                        {mine && !!m.content && !m.deleted_for_everyone && <button onClick={() => beginEdit(m)}><Pencil size={14} /> Edit message</button>}
                        <button onClick={() => deleteForMe(m)}><Trash2 size={14} /> Delete for me</button>
                        {mine && <button className="danger" onClick={() => deleteForEveryone(m)}><X size={14} /> Delete for everyone</button>}
                      </div>}
                    </div>
                    {!!messageReactions[m.id]?.length && <div className="message-reactions">{messageReactions[m.id].map(reaction => <button type="button" key={reaction.emoji} className={reaction.user_ids.includes(userId || "") ? "reaction-chip selected" : "reaction-chip"} onClick={() => void toggleReaction(m, reaction.emoji)} title={reaction.user_ids.length + " reaction(s)"}><span>{reaction.emoji}</span><small>{reaction.user_ids.length}</small></button>)}</div>}
                  </div>
                </div>
              </div>;
            })}
            <div ref={bottomRef} />
          </div>
          <form className={`composer-wrap ${isDraggingFile ? "composer-dragging" : ""}`} onSubmit={sendMessage} onDragEnter={e => { e.preventDefault(); if (e.dataTransfer.types.includes("Files")) setIsDraggingFile(true); }} onDragOver={e => { e.preventDefault(); if (e.dataTransfer.types.includes("Files")) setIsDraggingFile(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDraggingFile(false); }} onDrop={e => { e.preventDefault(); setIsDraggingFile(false); const dropped = e.dataTransfer.files?.[0]; if (dropped && /^(image|video)\//.test(dropped.type)) setFile(dropped); else if (dropped) notify("Choose an image or video to attach."); }}>
            {replyTo && <div className="reply-composer"><span className="reply-composer-icon"><Reply size={15} /></span><div><small>REPLYING TO {replyTo.sender_id === userId ? "YOURSELF" : (replyTo.sender?.display_name || "MESSAGE").toUpperCase()}</small><b>{replyTo.deleted_for_everyone ? "This message was deleted" : replyTo.content || (replyTo.media_url ? "Attachment" : "Message")}</b></div><button type="button" className="icon-button" aria-label="Cancel reply" onClick={() => setReplyTo(null)}><X size={16} /></button></div>}
            {file && <div className="attachment-preview-card">
              <div className="attachment-preview-icon">{file.type.startsWith("audio/") ? <Mic size={19} /> : file.type.startsWith("video/") ? <Video size={19} /> : <ImageIcon size={19} />}</div>
              <div className="attachment-preview-copy"><b>{file.name}</b><small>{file.type.startsWith("audio/") ? "Voice message" : file.type.startsWith("video/") ? "Video attachment" : "Photo attachment"} · {(file.size / 1048576).toFixed(1)} MB</small>{file.type.startsWith("audio/") && voicePreviewUrl && <AudioMessagePlayer src={voicePreviewUrl} />}</div>
              <button type="button" className="attachment-remove" aria-label="Remove attachment" onClick={() => { setFile(null); if (voicePreviewUrl) URL.revokeObjectURL(voicePreviewUrl); setVoicePreviewUrl(null); if (fileRef.current) fileRef.current.value = ""; }}><X size={16} /></button>
            </div>}
            <div className="composer">
              <button type="button" className="attach-button" title="Attach photo or video" onClick={() => fileRef.current?.click()} disabled={busy || isRecording}><Paperclip size={19} /></button>
              <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={e => setFile(e.target.files?.[0] || null)} />
              <button type="button" className={isRecording ? "attach-button recording-button" : "attach-button"} title={isRecording ? "Stop recording" : "Record voice message"} disabled={busy || (!!file && !isRecording)} onClick={() => isRecording ? stopVoiceRecording() : void startVoiceRecording()}>{isRecording ? <Square size={17} /> : <Mic size={19} />}</button>
              <input aria-label="Write a message" value={composer} onChange={e => handleComposerChange(e.target.value)} placeholder="Write something nice…" />
              <button className="send-button" disabled={busy || isRecording || (!composer.trim() && !file)}><Send size={17} /></button>
            </div>
          </form>
        </> : <div className="welcome-panel"><div className="welcome-icon"><img src="/oye-sun-mascot.svg" alt="" /></div><h2>Select a conversation</h2><button className="button primary" onClick={() => setFriendOpen(true)}><UserPlus size={16} /> Find people</button></div>}
      </main>
    </div>

    <CallManager userId={userId} conversationId={active?.id || null} peerId={active?.type === "direct" ? active.other_user_id || null : null} peerName={active ? conversationTitle(active) : ""} enabled={!!active && active.type === "direct"} />

    {statusOpen && <Modal title="Apne log ke Status" onClose={() => { setStatusOpen(false); setViewingStatusId(null); }}>
      <div className="status-panel">
        <form className="modal-form" onSubmit={postStatus}>
          <label>Share a thought<input className="input" value={statusText} onChange={e => setStatusText(e.target.value)} maxLength={500} placeholder="Aaj ka scene kya hai?…" /></label>
          <label>Add a photo or video<input className="input file-input" type="file" accept="image/*,video/*" onChange={e => setStatusFile(e.target.files?.[0] || null)} /></label>
          {statusFile && <p className="tiny muted">{statusFile.name} · {(statusFile.size / 1048576).toFixed(1)} MB</p>}
          <button className="button primary full" disabled={busy || (!statusText.trim() && !statusFile)}>{busy ? "Posting…" : "Post Status · 24h"}</button>
        </form>
        <div className="status-list-heading">RECENT STATUS UPDATES</div>
        {statusRows.length ? statusRows.map(status => <div className="status-row" key={status.id}>
          <button type="button" className="status-open" onClick={() => void viewStatus(status)}>
            <Avatar profile={status.profile || { display_name: "Friend" }} />
            <span className="friend-copy"><b>{status.user_id === userId ? "Your status" : status.profile?.display_name || "Friend"}</b><small>{status.viewed ? "Viewed" : "Tap to view"} · {new Date(status.created_at).toLocaleString()}</small></span>
            {status.user_id === userId && <span className="status-view-count"><Eye size={14}/>{status.view_count}</span>}
          </button>
        </div>) : <Empty title="No status yet" text="Share a photo, video or thought. It'll disappear after 24 hours." />}
        {viewingStatusId && (() => { const status = statusRows.find(row => row.id === viewingStatusId); if (!status) return null;
          return <div className="status-viewer">
            <div className="status-viewer-head"><b>{status.user_id === userId ? "Your status" : status.profile?.display_name || "Friend"}</b><button type="button" className="icon-button" onClick={() => setViewingStatusId(null)}><X size={16}/></button></div>
            {status.media_url && (status.media_type?.startsWith("video/") ? <video className="status-viewer-media" src={status.media_url} controls playsInline /> : <img className="status-viewer-media" src={status.media_url} alt="Status" />)}
            {status.content && <p>{status.content}</p>}
            {status.user_id === userId ? <><small><Eye size={14}/> {status.view_count} views</small>{statusViewers.map(view => <div className="status-viewer-person" key={view.viewer_id}><Avatar profile={view.profile} size="sm"/><span>{view.profile?.display_name || "Friend"}</span></div>)}<button className="button danger full" onClick={() => void deleteStatus(status.id)}>Delete status</button></> : <small>Disappears after 24 hours</small>}
          </div>;
        })()}
      </div>
    </Modal>}
    {profileOpen && <Modal title="Your profile & preferences" onClose={() => setProfileOpen(false)}>

      <form className="modal-form" onSubmit={saveProfile}>
        <div className="profile-preview"><Avatar profile={{ ...profile, display_name: profileName }} size="lg" /><div><b>{profileName || profile.display_name}</b><small>@{profileUsername || profile.username}</small></div></div>
        <label>Display name<input className="input" value={profileName} onChange={e => setProfileName(e.target.value)} required /></label>
        <label>Username<input className="input" value={profileUsername} onChange={e => setProfileUsername(e.target.value)} minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" required /></label>
        <label>Profile picture<input className="input file-input" type="file" accept="image/*" onChange={e => setProfileFile(e.target.files?.[0] || null)} /></label>
        <button className="button primary full" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
      </form>
      <section className="sound-preferences" aria-label="Sound preferences">
        <div className="sound-preferences-heading"><div><b>Sound effects</b><small>Little sounds for your conversations</small></div>
          <label className="sound-toggle"><input type="checkbox" checked={soundSettings.enabled} onChange={e => setSoundSettings(prev => ({ ...prev, enabled: e.target.checked }))} /><span>Enabled</span></label>
        </div>
        <label className="sound-option"><span><b>Sent messages</b><small>A soft pop when your message is sent</small></span><input type="checkbox" checked={soundSettings.sent} disabled={!soundSettings.enabled} onChange={e => setSoundSettings(prev => ({ ...prev, sent: e.target.checked }))} /></label>
        <label className="sound-option"><span><b>Reactions</b><small>A cheerful tone when you react</small></span><input type="checkbox" checked={soundSettings.reactions} disabled={!soundSettings.enabled} onChange={e => setSoundSettings(prev => ({ ...prev, reactions: e.target.checked }))} /></label>
        <label className="sound-option"><span><b>Notifications</b><small>Sound for messages in other chats or while away</small></span><input type="checkbox" checked={soundSettings.notifications} disabled={!soundSettings.enabled} onChange={e => setSoundSettings(prev => ({ ...prev, notifications: e.target.checked }))} /></label>
        <button type="button" className="button secondary full" onClick={() => playSound("notification")}>Preview notification sound</button>
        <p className="tiny muted">Preferences are saved on this device. Your browser may require one interaction before sounds can play.</p>
      </section>
    </Modal>}

    {forwardingMessage && <Modal title="Forward message" onClose={() => { setForwardingMessage(null); setForwardTargetId(""); }}>
      <div className="forward-modal">
        <div className="forward-preview-card">
          <div className="forward-preview-heading"><Forward size={14} /><span>FORWARDING MESSAGE</span></div>
          <div className="forward-preview-content">
            {forwardingMessage.media_type?.startsWith("image/") && (forwardingMessage.signed_media_url || forwardingMessage.media_url) && <img src={forwardingMessage.signed_media_url || forwardingMessage.media_url || ""} alt="Attachment preview" />}
            <div className="forward-preview-main"><div className="forward-preview-icon">{forwardingMessage.media_type?.startsWith("audio/") ? <Mic size={20} /> : forwardingMessage.media_type?.startsWith("video/") ? <Video size={20} /> : <MessageCircle size={20} />}</div><div><b>{forwardingMessage.content || (forwardingMessage.media_type?.startsWith("audio/") ? "Voice message" : forwardingMessage.media_type?.startsWith("video/") ? "Video attachment" : forwardingMessage.media_type?.startsWith("image/") ? "Photo attachment" : "Message")}</b><small>{forwardingMessage.sender?.display_name || "Original sender"} · {forwardingMessage.media_type?.startsWith("audio/") ? "Voice message" : forwardingMessage.media_type?.startsWith("video/") ? "Video" : forwardingMessage.media_type?.startsWith("image/") ? "Photo" : "Text message"}</small></div></div>
            {forwardingMessage.media_type?.startsWith("audio/") && (forwardingMessage.signed_media_url || forwardingMessage.media_url) && <AudioMessagePlayer src={forwardingMessage.signed_media_url || forwardingMessage.media_url || ""} />}
            <small className="forward-preview-footnote">The original message remains in its conversation.</small>
          </div>
        </div>
        <label>Choose a conversation
          <select className="input" value={forwardTargetId} onChange={e => setForwardTargetId(e.target.value)}>
            <option value="">Select a chat…</option>
            {conversations.filter(c => c.id !== active?.id).map(c => <option key={c.id} value={c.id}>{conversationTitle(c)}</option>)}
          </select>
        </label>
        <button type="button" className="button primary full" disabled={busy || !forwardTargetId} onClick={() => void forwardMessage()}>{busy ? "Forwarding…" : "Forward message"}</button>
      </div>
    </Modal>}
    {groupDetailsOpen && active?.type === "group" && <Modal title="Group details" onClose={() => setGroupDetailsOpen(false)}>
      <div className="group-details-panel">
        <form className="modal-form" onSubmit={renameCurrentGroup}>
          <label>Group name<input className="input" value={groupEditName} maxLength={60} onChange={e => setGroupEditName(e.target.value)} disabled={active.created_by !== userId} /></label>
          {active.created_by === userId && <button className="button secondary full" disabled={busy || !groupEditName.trim()}>Save group name</button>}
        </form>
        <div className="group-members-heading"><b>Members</b><span>{groupRoster.length} / 100</span></div>
        <div className="group-roster">
          {groupRoster.map(member => <div className="group-member-row" key={member.user_id}>
            <Avatar profile={{ display_name: member.display_name, username: member.username, avatar_url: member.avatar_url }} size="sm" />
            <span className="friend-copy"><b>{member.display_name}{member.user_id === userId ? " (you)" : ""}</b><small>@{member.username}</small></span>
            {member.role === "admin" && <span className="group-role"><Crown size={13} /> Admin</span>}
            {active.created_by === userId && member.user_id !== userId && <div className="group-member-actions">
              <button className="icon-button" title={member.role === "admin" ? "Make member" : "Make admin"} disabled={busy} onClick={() => void changeGroupRole(member, member.role === "admin" ? "member" : "admin")}>{member.role === "admin" ? <Users size={15} /> : <Crown size={15} />}</button>
              <button className="icon-button danger" title="Remove member" disabled={busy} onClick={() => void removeGroupMember(member)}><UserMinus size={15} /></button>
            </div>}
            {active.created_by !== userId && groupRoster.find(x => x.user_id === userId)?.role === "admin" && member.user_id !== userId && member.role !== "admin" && <button className="icon-button danger" title="Remove member" disabled={busy} onClick={() => void removeGroupMember(member)}><UserMinus size={15} /></button>}
          </div>)}
        </div>
        {groupRoster.find(x => x.user_id === userId)?.role === "admin" && <>
          <div className="group-members-heading"><b>Add friends</b><span>{friends.filter(p => !groupRoster.some(m => m.user_id === p.id)).length} available</span></div>
          <div className="member-picker group-add-picker">
            {friends.filter(p => !groupRoster.some(m => m.user_id === p.id)).map(p => <label className="member-option" key={p.id}><input type="checkbox" checked={groupAddMembers.includes(p.id)} onChange={e => setGroupAddMembers(prev => e.target.checked ? [...prev, p.id] : prev.filter(id => id !== p.id))} /><Avatar profile={p} size="sm" /><span>{p.display_name}</span></label>)}
          </div>
          <button className="button secondary full" disabled={busy || !groupAddMembers.length} onClick={() => void addMembersToGroup()}>Add selected members</button>
        </>}
        <div className="group-danger-actions">
          <button className="button secondary full" disabled={busy} onClick={() => void leaveCurrentGroup()}><LogOut size={15} /> Leave group</button>
          {active.created_by === userId && <button className="button danger full" disabled={busy} onClick={() => void deleteCurrentGroup()}><Trash2 size={15} /> Delete group for everyone</button>}
        </div>
      </div>
    </Modal>}

    {friendOpen && <Modal title="Find your people" onClose={() => { setFriendOpen(false); setPeople([]); setFriendSearch(""); }}>
      <form className="search-modal-form" onSubmit={searchPeople}><input className="input" value={friendSearch} onChange={e => setFriendSearch(e.target.value)} placeholder="Search username or email…" /><button className="button primary"><Search size={16} /> Search</button></form>
      <div className="modal-results">{people.map(p => <div className="friend-row" key={p.id}><Avatar profile={p} /><span className="friend-copy"><b>{p.display_name}</b><small>@{p.username}</small></span><button className="button secondary small" onClick={() => sendFriendRequest(p)}><UserPlus size={14} /> Jodo</button></div>)}</div>
      <p className="tiny muted">Search uses exact or prefix matching. Friends must accept a request before you can DM them.</p>
    </Modal>}

    {groupOpen && <Modal title="Create a group" onClose={() => setGroupOpen(false)}>
      <form className="modal-form" onSubmit={createGroup}>
        <label>Group name<input className="input" value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="The weekend crew" required /></label>
        <label>Add friends <span className="muted">(optional)</span></label>
        <div className="member-picker">{friends.map(p => <label className="member-option" key={p.id}><input type="checkbox" checked={groupMembers.includes(p.id)} onChange={e => setGroupMembers(prev => e.target.checked ? [...prev, p.id] : prev.filter(id => id !== p.id))} /><Avatar profile={p} size="sm" /><span>{p.display_name}</span></label>)}</div>
        <button className="button primary full" disabled={busy}>{busy ? "Creating…" : "Adda banao"}</button>
      </form>
    </Modal>}

    {toast && <div className="toast">{toast}</div>}
  </div>;
}

function Empty({ title, text, action, onClick }: { title: string; text: string; action?: string; onClick?: () => void }) {
  return <div className="empty-list"><div className="empty-list-icon">✧</div><b>{title}</b><p>{text}</p>{action && <button className="button secondary small" onClick={onClick}>{action}</button>}</div>;
}
function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className="modal-card"><div className="modal-header"><h3>{title}</h3><button className="icon-button" onClick={onClose}><X size={18} /></button></div>{children}</div></div>;
}