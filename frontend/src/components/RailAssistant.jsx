import { useState, useRef, useEffect } from "react";
import { API } from "../api";

const STARTERS = [
  "Comfortable train to Virar from Kandivali",
  "Trains from Borivali to Thane at 9 AM",
  "How crowded is Dadar at 6 PM?",
  "Tell me about 12951 Rajdhani",
];

function YatriqMascot({ mood = "idle", size = 56 }) {
  return (
    <svg
      className={`yatriq-mascot mood-${mood}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <g className="mascot-steam">
        <circle cx="24" cy="9" r="3.2" fill="#f7c85c" opacity="0.85" />
        <circle cx="32" cy="5.5" r="4" fill="#ffe49e" opacity="0.9" />
        <circle cx="40" cy="9" r="3" fill="#f7c85c" opacity="0.8" />
      </g>
      <g className="mascot-sparkles">
        <path d="M10 14L12 9L14 14L19 16L14 18L12 23L10 18L5 16L10 14Z" fill="#e2a21b" />
        <path d="M53 10L54.5 6L56 10L60 11.5L56 13L54.5 17L53 13L49 11.5L53 10Z" fill="#ffe08a" />
      </g>
      <path d="M24 18L32 12L40 18" stroke="#e2a21b" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="32" cy="11.5" r="2.2" fill="#fff5d6" />
      <rect x="13" y="18" width="38" height="34" rx="11" fill="#6e1a22" stroke="#e2a21b" strokeWidth="2.4" />
      <rect x="14.2" y="39" width="35.6" height="5.5" fill="#e2a21b" />
      <rect x="18" y="22.5" width="28" height="14.5" rx="6" fill="#fff9ef" />
      <g className="mascot-eyes">
        <circle cx="26.5" cy="29" r="2.7" fill="#171412" />
        <circle cx="27.3" cy="28.1" r="0.9" fill="#ffffff" />
        <circle cx="37.5" cy="29" r="2.7" fill="#171412" />
        <circle cx="38.3" cy="28.1" r="0.9" fill="#ffffff" />
      </g>
      <circle cx="21.8" cy="32.2" r="1.8" fill="#f59e9e" opacity="0.7" />
      <circle cx="42.2" cy="32.2" r="1.8" fill="#f59e9e" opacity="0.7" />
      <path
        d={mood === "thinking" ? "M29.5 33.2 Q32 32 34.5 33.2" : "M28.5 32.3 Q32 35.6 35.5 32.3"}
        stroke="#6e1a22"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="21.5" cy="47.2" r="2.5" fill="#ffe699" />
      <circle cx="42.5" cy="47.2" r="2.5" fill="#ffe699" />
      <rect x="28" y="46" width="8" height="2.4" rx="1.2" fill="#f5e6d3" opacity="0.85" />
      <g className="mascot-hand">
        <circle cx="54.5" cy="33" r="4.2" fill="#e2a21b" stroke="#171412" strokeWidth="1.5" />
      </g>
      <rect x="19" y="52" width="7" height="4.5" rx="2.2" fill="#171412" />
      <rect x="38" y="52" width="7" height="4.5" rx="2.2" fill="#171412" />
    </svg>
  );
}


const THINKING_STEPS = [
  { tag: "GTFS", line: "Scanning 3,721 real 2026 Mumbai locals..." },
  { tag: "CROWD", line: "Measuring peak-hour squeeze & comfort scores..." },
  { tag: "RADAR", line: "Checking live Mumbai rainfall & corridor load..." },
  { tag: "AI", line: "Picking the smoothest ride for you..." },
];

function AiThinkingStage() {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setStepIdx((i) => (i + 1) % THINKING_STEPS.length);
    }, 1350);
    return () => clearInterval(id);
  }, []);

  const current = THINKING_STEPS[stepIdx];

  return (
    <div className="chat-bubble assistant thinking-stage-card" role="status" aria-live="polite">
      <div className="thinking-track-scene">
        <div className="track-train-runner">
          <YatriqMascot mood="thinking" size={44} />
        </div>
        <div className="track-rail-line">
          <span className="track-rail-glow" />
        </div>
        <div className="track-sleepers" />
      </div>

      <div className="thinking-stage-meta">
        <div className="thinking-step-pills">
          {THINKING_STEPS.map((st, idx) => (
            <span
              key={st.tag}
              className={`step-chip ${idx === stepIdx ? "active" : idx < stepIdx ? "done" : ""}`}
            >
              {st.tag}
            </span>
          ))}
        </div>
        <p key={stepIdx} className="thinking-status-line">
          {current.line}
        </p>
      </div>
    </div>
  );
}

function ChatVisualChart({ chart }) {
  const [activeIdx, setActiveIdx] = useState(() => {
    const hi = chart?.items?.findIndex((it) => it.highlight);
    return hi >= 0 ? hi : 0;
  });

  if (!chart || !chart.items || chart.items.length === 0) return null;
  const activeItem = chart.items[activeIdx] || chart.items[0];
  const isDense = chart.items.length > 8;

  return (
    <div className="chat-chart-card">
      <div className="chat-chart-head">
        <strong>{chart.title}</strong>
        <span>{chart.subtitle}</span>
      </div>
      <div
        className={`chat-chart-bars ${isDense ? "is-dense" : ""}`}
        style={{ gridTemplateColumns: `repeat(${chart.items.length}, minmax(0, 1fr))` }}
      >
        {chart.items.map((item, idx) => (
          <button
            key={`${item.label}-${idx}`}
            type="button"
            className={`chat-bar-col ${activeIdx === idx ? "active" : ""} ${item.highlight ? "best" : ""}`}
            onMouseEnter={() => setActiveIdx(idx)}
            onClick={() => setActiveIdx(idx)}
            title={item.detail}
          >
            {!isDense && <em className="chat-bar-val">{item.display}</em>}
            <div className="chat-bar-track">
              <span
                className="chat-bar-fill"
                style={{
                  height: `${Math.max(12, Math.min(100, item.value))}%`,
                  background: item.color,
                  animationDelay: `${idx * 40}ms`,
                }}
              />
            </div>
            <small className="chat-bar-lbl">
              {isDense ? (idx % 3 === 0 ? item.label : "") : item.label}
            </small>
          </button>
        ))}
      </div>
      {activeItem && (
        <div className="chat-chart-readout">
          <i style={{ background: activeItem.color }} />
          <span>{activeItem.detail}</span>
        </div>
      )}
    </div>
  );
}

function FormattedReply({ text }) {
  const lines = (text || "").split("\n");
  return (
    <div className="chat-formatted">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="chat-gap" />;
        const isBullet = /^\s*[-•*]\s+/.test(line);
        const cleaned = isBullet ? line.replace(/^\s*[-•*]\s+/, "") : line;
        const parts = cleaned.split(/(\*\*[^*]+\*\*)/g);
        const content = parts.map((part, idx) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={idx}>{part.slice(2, -2)}</strong>
          ) : (
            <span key={idx}>{part}</span>
          )
        );
        return isBullet ? (
          <div key={i} className="chat-bullet">
            <span className="bullet-dot">•</span>
            <div>{content}</div>
          </div>
        ) : (
          <p key={i} className="chat-para">{content}</p>
        );
      })}
    </div>
  );
}

export default function RailAssistant({ onAction }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [panelSize, setPanelSize] = useState({ width: 500, height: 640 });
  const [mood, setMood] = useState("greeting");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Namaskar! I’m **YATRIQ Buddy**.\nAsk me for **Mumbai direct or cross-line routes**, **comfort windows**, **station crowd levels**, or **express trains** — or tap the mic to speak.",
      sources: ["2026 GTFS", "Interchange Engine", "Groq AI"],
      chart: null,
      action: null,
    },
  ]);

  const endRef = useRef(null);
  const speechSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    if (open) {
      setMood("greeting");
      const t = setTimeout(() => setMood("idle"), 2400);
      endRef.current?.scrollIntoView({ behavior: "smooth" });
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open]);

  const startResize = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = expanded ? Math.min(760, window.innerWidth - 48) : panelSize.width;
    const startH = expanded ? Math.min(window.innerHeight * 0.82, 760) : panelSize.height;
    setExpanded(false);

    const onMove = (ev) => {
      const nextW = Math.max(380, Math.min(window.innerWidth - 40, startW + (startX - ev.clientX)));
      const nextH = Math.max(460, Math.min(window.innerHeight - 110, startH + (startY - ev.clientY)));
      setPanelSize({ width: nextW, height: nextH });
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const toggleVoice = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || listening) return;
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || "";
      setListening(false);
      if (spoken.trim()) sendMessage(spoken.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const userMsg = { role: "user", content: text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);
    setMood("thinking");

    try {
      const res = await fetch(`${API}/api/assistant/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: nextHistory.slice(-4).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply || "Couldn't fetch a response right now.",
          sources: data.sources_used || [],
          chart: data.chart || null,
          action: data.action || null,
        },
      ]);
      setMood("answering");
      setTimeout(() => setMood("idle"), 2200);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Backend looks offline — make sure Uvicorn is running on port 8000.",
          sources: [],
          chart: null,
          action: null,
        },
      ]);
      setMood("idle");
    } finally {
      setLoading(false);
    }
  };

  const statusText = listening
    ? "Listening (en-IN)... speak your route!"
    : mood === "thinking"
    ? "Checking 2026 schedules & crowd index..."
    : mood === "answering"
    ? "Got your rail insight!"
    : mood === "greeting"
    ? "Namaskar! Ready to plan your ride"
    : "Grounded in Neon DB + Groq";

  const activeStyle = expanded
    ? { width: "min(760px, 94vw)", height: "min(82vh, 760px)" }
    : { width: `min(${panelSize.width}px, 94vw)`, height: `min(${panelSize.height}px, 84vh)` };

  return (
    <div className="assistant-dock">
      {open && (
        <div
          className={`assistant-panel ${expanded ? "is-expanded" : ""}`}
          style={activeStyle}
          role="dialog"
          aria-label="YATRIQ Rail Assistant"
        >
          <div className="assistant-resize-grip" onMouseDown={startResize} title="Drag corner to resize" />

          <div className="assistant-header">
            <div className="assistant-brand-row">
              <div className="mascot-avatar-ring">
                <YatriqMascot mood={mood} size={56} />
              </div>
              <div>
                <strong>YATRIQ Rail Buddy</strong>
                <span className={`assistant-status mood-${mood}`}>{statusText}</span>
              </div>
            </div>

            <div className="assistant-header-actions">
              <button
                type="button"
                className="assistant-icon-btn"
                onClick={() => setExpanded((e) => !e)}
                title={expanded ? "Restore size" : "Expand chat window"}
              >
                {expanded ? "⤡" : "⤢"}
              </button>
              <button
                type="button"
                className="assistant-icon-btn"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="assistant-messages">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`chat-bubble ${m.role} ${
                  i === messages.length - 1 && m.role === "assistant" ? "pop-in" : ""
                }`}
              >
                <FormattedReply text={m.content} />
                {m.chart && <ChatVisualChart chart={m.chart} />}
                {m.action && (
                  <button
                    type="button"
                    className="chat-action-btn"
                    onClick={() => {
                      onAction?.(m.action);
                      setOpen(false);
                    }}
                  >
                    {m.action.label}
                  </button>
                )}
                {m.sources && m.sources.length > 0 && (
                  <div className="chat-sources">
                    {m.sources.map((s) => (
                      <span key={s}>{s}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && <AiThinkingStage />}
            <div ref={endRef} />
          </div>

          <div className="assistant-starters">
            {STARTERS.map((q) => (
              <button key={q} type="button" onClick={() => sendMessage(q)} disabled={loading}>
                {q}
              </button>
            ))}
          </div>

          <form
            className="assistant-input-row"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <input
              type="text"
              placeholder={listening ? "Listening..." : "Ask e.g. Borivali to Thane at 9 AM..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            {speechSupported && (
              <button
                type="button"
                className={`voice-mic-btn ${listening ? "is-listening" : ""}`}
                onClick={toggleVoice}
                title="Speak your rail question (English-India)"
                aria-label="Voice input"
              >
                🎤
              </button>
            )}
            <button type="submit" disabled={loading}>
              Send
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className={`assistant-fab-cute ${open ? "is-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close YATRIQ AI" : "Open YATRIQ AI Buddy"}
      >
        <span className="fab-mascot-wrap">
          <YatriqMascot mood={open ? "idle" : "greeting"} size={64} />
        </span>
        <span className="fab-label">
          <strong>{open ? "Hide Buddy" : "Ask YATRIQ"}</strong>
          <small>{open ? "Click to minimize" : "Routes & Crowd AI"}</small>
        </span>
      </button>
    </div>
  );
}
