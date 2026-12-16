import { useEffect, useState } from "react";
import { API } from "../api";

function getIstNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value || 9) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value || 0);
  return { hour: h, minute: m, totalMin: h * 60 + m };
}

export default function PinnedCommuteBar({ onOpenRoute }) {
  const [pin, setPin] = useState(null);
  const [data, setData] = useState(null);
  const [nowMin, setNowMin] = useState(getIstNow().totalMin);

  useEffect(() => {
    const load = () => {
      try {
        const saved = JSON.parse(localStorage.getItem("yatriq_pinned_commute") || "null");
        setPin(saved);
        if (!saved?.from || !saved?.to) return;
        const ist = getIstNow();
        setNowMin(ist.totalMin);
        fetch(
          `${API}/api/mumbai/plan?from_stop=${encodeURIComponent(saved.from)}&to_stop=${encodeURIComponent(saved.to)}&hour=${ist.hour}&minute=${ist.minute}&limit=4`
        )
          .then((r) => (r.ok ? r.json() : null))
          .then(setData)
          .catch(() => {});
      } catch {
        setPin(null);
      }
    };
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  if (!pin || !data) return null;

  const nextDirect = data.trains?.[0];
  const nextInterchange = !nextDirect ? data.interchanges?.[0] : null;
  const nextItem = nextDirect || nextInterchange;
  if (!nextItem) return null;

  const minsLeft = Math.max(0, Number(nextItem.dep_min) - nowMin);
  const countdown = minsLeft === 0 ? "Departing now" : `in ${minsLeft} min`;

  return (
    <div className="pinned-live-bar">
      <div className="container-narrow pinned-live-inner">
        <div className="pinned-live-left">
          <span className="live-pulse-dot" />
          <div>
            <strong>
              My Pinned Commute: {data.from_station.stop_name} → {data.to_station.stop_name}
            </strong>
            <span>
              Next {nextDirect ? `${nextDirect.service_type} local` : `connection via ${nextInterchange.interchange_hub}`}{" "}
              <strong>{countdown}</strong> ({nextItem.dep_time?.slice(0, 5)} → {nextItem.arr_time?.slice(0, 5)}) ·{" "}
              Comfort {nextItem.comfort_score}/100 ({nextItem.crowd_tier})
            </span>
          </div>
        </div>
        <button
          type="button"
          className="btn-primary-gold pinned-open-btn"
          onClick={() => onOpenRoute?.(pin.from, pin.to, getIstNow().hour)}
        >
          Open Full Schedule →
        </button>
      </div>
    </div>
  );
}
