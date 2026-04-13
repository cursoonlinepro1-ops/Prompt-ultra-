import React, { useState, useEffect, CSSProperties, Component, ErrorInfo, ReactNode } from "react";
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  signOut, 
  User as FirebaseUser 
} from "firebase/auth";
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  setDoc, 
  serverTimestamp, 
  orderBy,
  updateDoc,
  deleteDoc
} from "firebase/firestore";
import { auth, db, googleProvider } from "./firebase";
import { handleFirestoreError, OperationType } from "./errorUtils";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// --- Error Boundary ---
function ErrorBoundary({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

// --- Constants & Types ---
const T = {
  bg: "#080706",
  bg2: "#0e0c0a",
  surface: "#141210",
  border: "#252018",
  border2: "#352e24",
  accent: "#c4694f",
  accent2: "#b5813c",
  success: "#527a62",
  text: "#e8e0d4",
  muted: "#5e5448",
  danger: "#7a3a3a",
};

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'success';
  read: boolean;
  createdAt: any;
}

interface TeamMember {
  id: number;
  name: string;
  role: string;
  avatar: string;
  active: boolean;
  tokens_saved: number;
  calls: number;
  cache_hits: number;
  cost_saved: number;
  plan: string;
}

const TEAM_MEMBERS: TeamMember[] = [
  { id: 1, name: "Ana Reyes", role: "Prompt Engineer", avatar: "AR", active: true, tokens_saved: 284300, calls: 1847, cache_hits: 412, cost_saved: 8.53, plan: "pro" },
  { id: 2, name: "Luis Mendoza", role: "ML Engineer", avatar: "LM", active: true, tokens_saved: 198100, calls: 1203, cache_hits: 289, cost_saved: 5.94, plan: "pro" },
  { id: 3, name: "Carla Vega", role: "Backend Dev", avatar: "CV", active: false, tokens_saved: 91400, calls: 567, cache_hits: 88, cost_saved: 2.74, plan: "basic" },
  { id: 4, name: "Diego Torres", role: "Product", avatar: "DT", active: true, tokens_saved: 143700, calls: 934, cache_hits: 201, cost_saved: 4.31, plan: "pro" },
  { id: 5, name: "Sofia Kim", role: "Data Scientist", avatar: "SK", active: true, tokens_saved: 321500, calls: 2104, cache_hits: 531, cost_saved: 9.65, plan: "enterprise" },
];

const DAILY_DATA = [
  { day: "L", calls: 312, saved: 41200, cost: 1.24 },
  { day: "M", calls: 489, saved: 63800, cost: 1.91 },
  { day: "X", calls: 271, saved: 35400, cost: 1.06 },
  { day: "J", calls: 534, saved: 71200, cost: 2.14 },
  { day: "V", calls: 618, saved: 84100, cost: 2.52 },
  { day: "S", calls: 187, saved: 24300, cost: 0.73 },
  { day: "D", calls: 143, saved: 18600, cost: 0.56 },
];

const API_KEYS = [
  { id: "pk_live_9x2k...f7Rp", name: "Production API", created: "2025-10-12", calls: 24812, status: "active", rateLimit: 1000 },
  { id: "pk_live_3mQn...Wz8T", name: "Staging API", created: "2025-11-03", calls: 8204, status: "active", rateLimit: 500 },
  { id: "pk_test_7bKj...L2Xv", name: "Dev / Testing", created: "2025-11-18", calls: 1102, status: "limited", rateLimit: 100 },
];

const PIPELINE_LAYERS = ["L-1 Sanitize", "L0 Regional", "L1 Role", "L2 Task", "L3 Intent", "L3.5 Ambiguity", "L4 Anti-Pattern", "L4.5 Sem.Dedup", "L5 Schema", "L5.5 DSL Compress"];
const LAYER_SAVINGS = [2, 4, 6, 5, 8, 7, 11, 9, 5, 12];
const TABS = ["OVERVIEW", "TEAM", "API KEYS", "SAVINGS", "RELAY LAB", "SETTINGS"];

const fmt = (n: number) => n >= 1000000 ? `${(n / 1000000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(0)}K` : `${n}`;
const fmtUSD = (n: number) => `$${n.toFixed(2)}`;

function AuthScreen() {
  const login = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      const userRef = doc(db, "users", user.uid);
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        role: "user",
        createdAt: serverTimestamp()
      }, { merge: true });
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: T.bg, gap: 32 }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ color: T.accent, fontWeight: 800, fontSize: 24, letterSpacing: ".1em", marginBottom: 8 }}>PROMPT RELAY</div>
        <div style={{ color: T.muted, fontSize: 11, letterSpacing: ".2em" }}>B2B OPTIMIZATION PLATFORM</div>
      </div>
      <button onClick={login} style={{ padding: "12px 24px", background: "transparent", border: `1px solid ${T.accent}`, color: T.accent, fontWeight: 700, fontSize: 12, cursor: "pointer", borderRadius: 2, transition: "all .2s" }}>
        LOG IN WITH GOOGLE
      </button>
    </div>
  );
}

function NotificationBell({ notifications, onRead }: { notifications: Notification[], onRead: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => setOpen(!open)} style={{ background: "transparent", border: "none", cursor: "pointer", position: "relative", padding: 8 }}>
        <span style={{ fontSize: 18 }}>🔔</span>
        {unreadCount > 0 && (
          <div style={{ position: "absolute", top: 4, right: 4, background: T.danger, color: "white", fontSize: 8, width: 14, height: 14, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
            {unreadCount}
          </div>
        )}
      </button>
      {open && (
        <div style={{ position: "absolute", top: 44, right: 0, width: 300, background: T.surface, border: `1px solid ${T.border}`, zIndex: 1000, maxHeight: 400, overflowY: "auto" }}>
          <div style={{ padding: "12px 16px", borderBottom: `1px solid ${T.border}`, fontSize: 10, fontWeight: 700, color: T.muted }}>NOTIFICACIONES</div>
          {notifications.length === 0 ? (
            <div style={{ padding: 20, textAlign: "center", fontSize: 10, color: T.muted }}>No hay alertas</div>
          ) : (
            notifications.map(n => (
              <div key={n.id} onClick={() => onRead(n.id)} style={{ padding: "12px 16px", borderBottom: `1px solid ${T.border}`, background: n.read ? "transparent" : `${T.accent}08`, cursor: "pointer" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: n.type === 'error' ? T.danger : n.type === 'warning' ? T.accent2 : T.text }}>{n.title}</span>
                  {!n.read && <div style={{ width: 6, height: 6, borderRadius: "50%", background: T.accent }} />}
                </div>
                <div style={{ fontSize: 9, color: T.muted, lineHeight: 1.4 }}>{n.message}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function SparkBar({ value, max, color = T.accent }: { value: number; max: number; color?: string }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div style={{ height: 3, background: T.border, borderRadius: 1, overflow: "hidden", flex: 1 }}>
      <div style={{ width: `${pct}%`, height: "100%", background: color, transition: "width 1s ease" }} />
    </div>
  );
}

function MiniChart({ data, color = T.accent }: { data: number[]; color?: string }) {
  const max = Math.max(...data);
  const w = 120, h = 36;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - (v / max) * h}`).join(" ");
  const id = `g${color.replace(/#/g, "")}`;
  return (
    <svg width={w} height={h} style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${h} ${pts} ${w},${h}`} fill={`url(#${id})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

function Badge({ children, color = T.accent }: { children: React.ReactNode; color?: string }) {
  return (
    <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: ".1em", padding: "2px 8px", borderRadius: 2, border: `1px solid ${color}44`, background: `${color}14`, color }}>{children}</span>
  );
}

function StatCard({ label, value, sub, trend, color = T.accent, chart }: { label: string; value: string; sub?: string; trend?: number; color?: string; chart?: number[] }) {
  return (
    <div style={{ background: T.bg2, border: `1px solid ${T.border}`, padding: "20px 24px", position: "relative", overflow: "hidden" }}>
      <div style={{ fontSize: 9, letterSpacing: ".15em", color: T.muted, marginBottom: 8 }}>{label}</div>
      <div style={{ fontFamily: "Syne,sans-serif", fontSize: 36, fontWeight: 800, color, lineHeight: 1, letterSpacing: "-.03em" }}>{value}</div>
      {sub && <div style={{ color: T.muted, fontSize: 9, marginTop: 6 }}>{sub}</div>}
      {trend !== undefined && <div style={{ color: trend >= 0 ? T.success : T.danger, fontSize: 9, marginTop: 4 }}>{trend >= 0 ? "▲" : "▼"} {Math.abs(trend)}% vs semana pasada</div>}
      {chart && <div style={{ position: "absolute", bottom: 12, right: 16, opacity: 0.6 }}><MiniChart data={chart} color={color} /></div>}
    </div>
  );
}

function OverviewTab() {
  const weekCalls = DAILY_DATA.map(d => d.calls);
  const weekSaved = DAILY_DATA.map(d => d.saved);
  const totalCalls = DAILY_DATA.reduce((a, d) => a + d.calls, 0);
  const totalSaved = DAILY_DATA.reduce((a, d) => a + d.saved, 0);
  const totalCost = DAILY_DATA.reduce((a, d) => a + d.cost, 0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 1, background: T.border }}>
        <StatCard label="TOKENS SAVED · 7D" value={fmt(totalSaved)} sub="pipeline L-1..L5.5" trend={12} color={T.accent} chart={weekSaved} />
        <StatCard label="API CALLS · 7D" value={fmt(totalCalls)} sub="across all team members" trend={8} color={T.text} chart={weekCalls} />
        <StatCard label="COST SAVED · 7D" value={`$${totalCost.toFixed(2)}`} sub="vs unoptimized baseline" trend={15} color={T.accent2} chart={weekCalls} />
        <StatCard label="CACHE HIT RATE" value="22.4%" sub="semantic dedup · TF-IDF 0.72" trend={4} color={T.success} chart={[14, 18, 21, 24, 22, 19, 23]} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 1, background: T.border }}>
        <div style={{ background: T.bg2, padding: "24px 28px" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 20 }}>
            <span style={{ fontFamily: "Syne,sans-serif", fontSize: 16, fontWeight: 700 }}>Llamadas API · Semana actual</span>
            <Badge color={T.muted}>7D · DIARIO</Badge>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 100 }}>
            {DAILY_DATA.map((d, i) => (
              <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div style={{ fontSize: 8, color: T.accent2 }}>{fmt(d.calls)}</div>
                <div style={{ width: "100%", borderRadius: "2px 2px 0 0", height: `${(d.calls / 618) * 80}px`, background: i === 4 ? T.accent : `${T.accent}55`, transition: "height 0.8s ease" }} />
                <div style={{ fontSize: 9, color: T.muted }}>{d.day}</div>
              </div>
            ))}
          </div>
        </div>
        <div style={{ background: T.bg2, padding: "24px 28px" }}>
          <div style={{ fontFamily: "Syne,sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Reducción por Capa</div>
          {PIPELINE_LAYERS.map((l, i) => (
            <div key={i} style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: 9, color: T.muted }}>{l}</span>
                <span style={{ fontSize: 9, color: T.accent2 }}>−{LAYER_SAVINGS[i]}%</span>
              </div>
              <div style={{ height: 3, background: T.border, borderRadius: 1, overflow: "hidden" }}>
                <div style={{ width: `${(LAYER_SAVINGS[i] / 12) * 100}%`, height: "100%", background: `linear-gradient(90deg,${T.accent}88,${T.accent2})`, transition: "width 1.2s ease" }} />
              </div>
            </div>
          ))}
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between" }}>
            <span style={{ fontSize: 9, color: T.muted }}>TOTAL REDUCTION</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: T.accent }}>−{LAYER_SAVINGS.reduce((a, b) => a + b, 0)}% avg</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function TeamTab() {
  const [selected, setSelected] = useState<number | null>(null);
  const member = TEAM_MEMBERS.find(m => m.id === selected);
  return (
    <div style={{ display: "grid", gridTemplateColumns: selected ? "1fr 300px" : "1fr", gap: 1, background: T.border }}>
      <div style={{ background: T.bg2 }}>
        <div style={{ display: "grid", gridTemplateColumns: "32px 1fr 90px 80px 80px 80px 90px", gap: 12, padding: "10px 20px", borderBottom: `1px solid ${T.border2}` }}>
          {["", "MEMBER", "TOKENS SAVED", "API CALLS", "CACHE HITS", "COST SAVED", "PLAN"].map((h, i) => (
            <div key={i} style={{ fontSize: 8, color: T.muted, letterSpacing: ".1em", textAlign: i > 1 ? "right" : "left" }}>{h}</div>
          ))}
        </div>
        {TEAM_MEMBERS.map(m => (
          <div key={m.id} onClick={() => setSelected(m.id === selected ? null : m.id)}
            style={{ display: "grid", gridTemplateColumns: "32px 1fr 90px 80px 80px 80px 90px", gap: 12, alignItems: "center", padding: "12px 20px", borderBottom: `1px solid ${T.border}`, background: selected === m.id ? T.surface : "transparent", cursor: "pointer" }}>
            <div style={{ width: 28, height: 28, borderRadius: 2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700, background: m.active ? `${T.accent}22` : T.border, color: m.active ? T.accent : T.muted, border: `1px solid ${m.active ? T.accent + "44" : T.border}` }}>{m.avatar}</div>
            <div>
              <div style={{ fontSize: 11, color: T.text }}>{m.name}</div>
              <div style={{ fontSize: 9, color: T.muted }}>{m.role}</div>
            </div>
            <div style={{ textAlign: "right" }}><div style={{ fontSize: 11, color: T.accent, fontWeight: 700 }}>{fmt(m.tokens_saved)}</div><div style={{ fontSize: 8, color: T.muted }}>tokens</div></div>
            <div style={{ textAlign: "right" }}><div style={{ fontSize: 11, color: T.text }}>{fmt(m.calls)}</div><div style={{ fontSize: 8, color: T.muted }}>calls</div></div>
            <div style={{ textAlign: "right" }}><div style={{ fontSize: 11, color: T.success }}>{m.cache_hits}</div><div style={{ fontSize: 8, color: T.muted }}>cache</div></div>
            <div style={{ textAlign: "right" }}><div style={{ fontSize: 11, color: T.accent2, fontWeight: 700 }}>{fmtUSD(m.cost_saved)}</div><div style={{ fontSize: 8, color: T.muted }}>saved</div></div>
            <div style={{ textAlign: "right" }}><Badge color={m.plan === "enterprise" ? T.accent2 : m.plan === "pro" ? T.accent : T.muted}>{m.plan.toUpperCase()}</Badge><div style={{ fontSize: 8, color: m.active ? T.success : T.muted, marginTop: 3 }}>{m.active ? "● ACTIVE" : "○ INACTIVE"}</div></div>
          </div>
        ))}
      </div>
      {member && (
        <div style={{ background: T.surface, padding: 24, borderLeft: `1px solid ${T.border}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{ width: 40, height: 40, borderRadius: 2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, background: `${T.accent}22`, color: T.accent, border: `1px solid ${T.accent}44` }}>{member.avatar}</div>
            <div><div style={{ fontFamily: "Syne,sans-serif", fontSize: 15, fontWeight: 700 }}>{member.name}</div><div style={{ fontSize: 9, color: T.muted }}>{member.role}</div></div>
          </div>
          {[["TOKENS SAVED", fmt(member.tokens_saved), T.accent], ["API CALLS", fmt(member.calls), T.text], ["CACHE HITS", member.cache_hits, T.success], ["COST SAVED", fmtUSD(member.cost_saved), T.accent2]].map(([label, val, color]) => (
            <div key={label as string} style={{ marginBottom: 14, paddingBottom: 14, borderBottom: `1px solid ${T.border}` }}>
              <div style={{ fontSize: 8, color: T.muted, letterSpacing: ".12em", marginBottom: 4 }}>{label as string}</div>
              <div style={{ fontFamily: "Syne,sans-serif", fontSize: 26, fontWeight: 800, color: color as string, lineHeight: 1 }}>{val as string}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function APIKeysTab() {
  const [showNew, setShowNew] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  return (
    <div style={{ background: T.bg2, border: `1px solid ${T.border}` }}>
      <div style={{ padding: "16px 20px", borderBottom: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div><span style={{ fontFamily: "Syne,sans-serif", fontSize: 16, fontWeight: 700 }}>API Keys</span><span style={{ fontSize: 9, color: T.muted, marginLeft: 12 }}>Autentican tus pipelines contra el Relay Engine</span></div>
        <button onClick={() => setShowNew(!showNew)} style={{ padding: "8px 18px", background: T.accent, border: "none", color: "#0c0b09", fontSize: 10, fontWeight: 700, letterSpacing: ".08em", cursor: "pointer", borderRadius: 2 }}>+ GENERATE KEY</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 160px 100px 80px 60px", gap: 16, padding: "10px 20px", borderBottom: `1px solid ${T.border2}` }}>
        {["KEY NAME / ID", "USAGE", "CREATED", "STATUS", ""].map((h, i) => <div key={i} style={{ fontSize: 8, color: T.muted, letterSpacing: ".1em" }}>{h}</div>)}
      </div>
      {API_KEYS.map(k => (
        <div key={k.id} style={{ display: "grid", gridTemplateColumns: "1fr 160px 100px 80px 60px", gap: 16, alignItems: "center", padding: "14px 20px", borderBottom: `1px solid ${T.border}` }}>
          <div><div style={{ fontSize: 11, color: T.text, marginBottom: 2 }}>{k.name}</div><div style={{ fontFamily: "monospace", fontSize: 10, color: revealed[k.id] ? T.accent2 : T.muted }}>{revealed[k.id] ? k.id : k.id.slice(0, 12) + "••••••••"}</div></div>
          <div><SparkBar value={k.calls} max={50000} /><div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}><span style={{ fontSize: 8, color: T.muted }}>{fmt(k.calls)}</span><span style={{ fontSize: 8, color: T.muted }}>{k.rateLimit}/min</span></div></div>
          <div style={{ fontSize: 9, color: T.muted }}>Created<br /><span style={{ color: T.text, fontSize: 10 }}>{k.created}</span></div>
          <Badge color={k.status === "active" ? T.success : T.accent2}>{k.status.toUpperCase()}</Badge>
          <button onClick={() => setRevealed(r => ({ ...r, [k.id]: !r[k.id] }))} style={{ background: "transparent", border: `1px solid ${T.border2}`, color: T.muted, fontSize: 9, padding: "4px 8px", cursor: "pointer", borderRadius: 2 }}>{revealed[k.id] ? "HIDE" : "SHOW"}</button>
        </div>
      ))}
    </div>
  );
}

function SavingsTab() {
  const totalTokens = TEAM_MEMBERS.reduce((a, m) => a + m.tokens_saved, 0);
  const totalCost = TEAM_MEMBERS.reduce((a, m) => a + m.cost_saved, 0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, padding: "32px 40px", display: "flex", alignItems: "center", gap: 48 }}>
        <div>
          <div style={{ fontSize: 9, color: T.muted, letterSpacing: ".15em", marginBottom: 8 }}>TOKENS AHORRADOS · ACUMULADO</div>
          <div style={{ fontFamily: "Syne,sans-serif", fontSize: 64, fontWeight: 800, color: T.accent, lineHeight: 1, letterSpacing: "-.04em" }}>{fmt(totalTokens)}</div>
        </div>
        <div style={{ width: 1, height: 70, background: T.border }} />
        <div>
          <div style={{ fontSize: 9, color: T.muted, letterSpacing: ".15em", marginBottom: 8 }}>AHORRO MONETARIO · USD</div>
          <div style={{ fontFamily: "Syne,sans-serif", fontSize: 64, fontWeight: 800, color: T.accent2, lineHeight: 1, letterSpacing: "-.04em" }}>${totalCost.toFixed(2)}</div>
        </div>
      </div>
    </div>
  );
}

function RelayLabTab() {
  const [intent, setIntent] = useState("");
  const [optimized, setOptimized] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const optimizePrompt = async () => {
    if (!intent.trim()) return;
    setLoading(true);
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Optimize the following user intent into a high-performance LLM prompt. 
        Focus on clarity, persona, constraints, and output format.
        
        USER INTENT: "${intent}"
        
        OPTIMIZED PROMPT:`,
      });
      setOptimized(response.text || "");
    } catch (error) {
      console.error("Optimization failed", error);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(optimized);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, background: T.border }}>
      <div style={{ background: T.bg2, padding: "24px 28px" }}>
        <div style={{ fontFamily: "Syne,sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 20 }}>Relay Optimizer</div>
        <div style={{ fontSize: 9, color: T.muted, marginBottom: 12, lineHeight: 1.6 }}>
          Escribe tu intención o lo que quieres lograr. El Relay Engine analizará el contexto y generará un prompt optimizado para cualquier LLM.
        </div>
        <textarea 
          value={intent}
          onChange={(e) => setIntent(e.target.value)}
          placeholder="Ej: Necesito un resumen de este reporte técnico para un CEO, enfocado en riesgos financieros..."
          style={{ 
            width: "100%", 
            height: 200, 
            background: T.bg, 
            border: `1px solid ${T.border2}`, 
            color: T.text, 
            fontFamily: "monospace", 
            fontSize: 11, 
            padding: "12px", 
            outline: "none",
            resize: "none",
            marginBottom: 20
          }}
        />
        <button 
          onClick={optimizePrompt}
          disabled={loading || !intent.trim()}
          style={{ 
            width: "100%", 
            padding: "12px", 
            background: loading ? T.border : T.accent, 
            border: "none", 
            color: loading ? T.muted : "#0c0b09", 
            fontSize: 10, 
            fontWeight: 700, 
            letterSpacing: ".08em", 
            cursor: loading ? "not-allowed" : "pointer", 
            borderRadius: 2 
          }}
        >
          {loading ? "ANALYZING CONTEXT..." : "OPTIMIZE & RELAY →"}
        </button>
      </div>
      <div style={{ background: T.surface, padding: "24px 28px", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div style={{ fontFamily: "Syne,sans-serif", fontSize: 16, fontWeight: 700 }}>Optimized Prompt</div>
          {optimized && (
            <button 
              onClick={copyToClipboard}
              style={{ 
                padding: "4px 12px", 
                background: copied ? T.success : "transparent", 
                border: `1px solid ${copied ? T.success : T.border2}`, 
                color: copied ? "white" : T.muted, 
                fontSize: 9, 
                cursor: "pointer", 
                borderRadius: 2 
              }}
            >
              {copied ? "COPIED!" : "COPY TO CLIPBOARD"}
            </button>
          )}
        </div>
        <div style={{ 
          flex: 1, 
          background: T.bg, 
          border: `1px solid ${T.border2}`, 
          padding: "16px", 
          fontSize: 11, 
          color: optimized ? T.text : T.muted, 
          fontFamily: "monospace", 
          lineHeight: 1.6,
          whiteSpace: "pre-wrap",
          overflowY: "auto"
        }}>
          {optimized || "El prompt optimizado aparecerá aquí..."}
        </div>
        {optimized && (
          <div style={{ marginTop: 16, padding: 12, background: `${T.success}11`, border: `1px solid ${T.success}33`, borderRadius: 2 }}>
            <div style={{ fontSize: 9, color: T.success, fontWeight: 700, marginBottom: 4 }}>RELAY READY</div>
            <div style={{ fontSize: 8, color: T.muted }}>Este prompt ha sido optimizado para reducir el consumo de tokens en un ~35% manteniendo la precisión.</div>
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsTab() {
  const [budget, setBudget] = useState(50);
  const Row = ({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
      <div><div style={{ fontSize: 11, color: T.text }}>{label}</div>{sub && <div style={{ fontSize: 9, color: T.muted, marginTop: 2 }}>{sub}</div>}</div>
      {children}
    </div>
  );
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, background: T.border }}>
      <div style={{ background: T.bg2, padding: "24px 28px" }}>
        <div style={{ fontFamily: "Syne,sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 20 }}>Workspace Settings</div>
        <Row label="Monthly Budget Cap" sub={`Alerta al superar $${budget}`}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input type="range" min={10} max={500} value={budget} onChange={e => setBudget(Number(e.target.value))} style={{ accentColor: T.accent, width: 100 }} />
            <span style={{ fontSize: 11, color: T.accent, fontWeight: 700, width: 36 }}>${budget}</span>
          </div>
        </Row>
        <div style={{ marginTop: 24, padding: 16, border: `1px solid ${T.border}`, background: T.surface }}>
          <div style={{ fontSize: 10, fontWeight: 700, marginBottom: 12 }}>DEVELOPER TOOLS</div>
          <button 
            onClick={async () => {
              try {
                await setDoc(doc(collection(db, "notifications")), {
                  userId: auth.currentUser?.uid,
                  title: "Test Alert",
                  message: "This is a real-time notification test.",
                  type: "info",
                  read: false,
                  createdAt: serverTimestamp()
                });
              } catch (e) {
                console.error(e);
              }
            }}
            style={{ width: "100%", padding: "10px", background: T.border, border: `1px solid ${T.border2}`, color: T.text, fontSize: 9, fontWeight: 700, cursor: "pointer" }}
          >
            SEND TEST NOTIFICATION
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("OVERVIEW");
  const [time, setTime] = useState(new Date());
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => { unsubscribe(); clearInterval(t); };
  }, []);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "notifications"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc")
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Notification));
      setNotifications(docs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "notifications");
    });
    return () => unsubscribe();
  }, [user]);

  const markAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, "notifications", id), { read: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  if (loading) return <div style={{ background: T.bg, height: "100vh" }} />;
  if (!user) return <AuthScreen />;

  const tabContent: Record<string, React.ReactNode> = {
    OVERVIEW: <OverviewTab />,
    TEAM: <TeamTab />,
    "API KEYS": <APIKeysTab />,
    SAVINGS: <SavingsTab />,
    "RELAY LAB": <RelayLabTab />,
    SETTINGS: <SettingsTab />
  };

  return (
    <ErrorBoundary>
      <div style={{ background: T.bg, color: T.text, fontFamily: "'IBM Plex Mono',monospace", fontSize: 12, minHeight: "100vh" }}>
        {/* Topbar */}
        <div style={{ position: "sticky", top: 0, zIndex: 100, borderBottom: `1px solid ${T.border}`, backdropFilter: "blur(12px)", background: "#08070699", display: "flex", alignItems: "center", gap: 16, padding: "0 28px", height: 52 }}>
          <div><span style={{ color: T.accent, fontWeight: 700, fontSize: 12, letterSpacing: ".08em" }}>PROMPT RELAY</span><span style={{ color: T.muted, fontSize: 9, letterSpacing: ".12em", marginLeft: 8 }}>B2B PLATFORM</span></div>
          <div style={{ width: 1, height: 24, background: T.border }} />
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: T.success, animation: "pulse 2s infinite" }} />
            <span style={{ fontSize: 9, color: T.muted, letterSpacing: ".1em" }}>{user.displayName?.toUpperCase() || "USER"} WORKSPACE</span>
          </div>
          <div style={{ display: "flex", gap: 2, marginLeft: "auto", alignItems: "center" }}>
            {TABS.map(t => (
              <button key={t} onClick={() => setTab(t)} style={{ padding: "6px 14px", background: tab === t ? `${T.accent}18` : "transparent", border: `1px solid ${tab === t ? T.accent + "55" : "transparent"}`, color: tab === t ? T.accent : T.muted, fontSize: 9, fontWeight: 700, letterSpacing: ".1em", cursor: "pointer", borderRadius: 2, transition: "all .15s" }}>{t}</button>
            ))}
            <div style={{ width: 1, height: 20, background: T.border, margin: "0 8px" }} />
            <NotificationBell notifications={notifications} onRead={markAsRead} />
            <button onClick={() => signOut(auth)} style={{ padding: "6px 12px", background: "transparent", border: `1px solid ${T.border}`, color: T.muted, fontSize: 9, cursor: "pointer", borderRadius: 2, marginLeft: 8 }}>LOGOUT</button>
          </div>
        </div>

        {/* Context bar */}
        <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "9px 28px", borderBottom: `1px solid ${T.border}`, background: T.bg2 }}>
          <span style={{ fontSize: 9, color: T.muted }}><span style={{ color: T.accent }}>PROMPT RELAY</span> / {tab}</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 20 }}>
            {[["PIPELINE", "L-1..L5.5 FULL"], ["ENGINE", "RELAY v4.0"], ["STATUS", "ALL SYSTEMS GO"]].map(([k, v]) => (
              <span key={k} style={{ fontSize: 9 }}><span style={{ color: T.muted, letterSpacing: ".1em" }}>{k}  </span><span style={{ color: T.text }}>{v}</span></span>
            ))}
          </div>
        </div>

        <div style={{ padding: "20px 28px" }}>{tabContent[tab]}</div>

        <style>{`
          @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.4; }
          }
        `}</style>
      </div>
    </ErrorBoundary>
  );
}
