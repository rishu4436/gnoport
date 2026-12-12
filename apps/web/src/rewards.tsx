"use client";

import Link from "next/link";
import { ArrowUpRight, Check, Copy, Gift, History, Medal, RefreshCw, Trophy, Users, Zap } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, post } from "./client";
import { signInWithAdena } from "./wallet";

type Board = ReturnType<typeof import("../../api/src/rewards").rewardBoard>;

const number = (n: number) => n.toLocaleString("en-US");
const colors = ["#ffac79", "#c9d9f5", "#ffdb79", "#7ce4cb", "#b294ff"];

function Emblem({ tier }: { tier: number }) {
  return (
    <svg className="rw-emblem" viewBox="0 0 340 304" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="rw-face" x2=".94" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".25" stopColor={colors[tier]} />
          <stop offset=".58" stopColor="#8254e4" />
          <stop offset=".84" stopColor="#392966" />
          <stop offset="1" stopColor="#d9c8ff" />
        </linearGradient>
        <linearGradient id="rw-light" x2=".8" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor={colors[tier]} />
        </linearGradient>
        <linearGradient id="rw-dark" x2=".4" y2="1">
          <stop stopColor="#6746b2" />
          <stop offset="1" stopColor="#171029" />
        </linearGradient>
      </defs>
      <g transform="translate(170 152)">
        <circle r="130" stroke="#c8acff" opacity=".2" />
        <circle r="121" stroke="#cfb7ff" strokeWidth="5" strokeDasharray="1 6" opacity=".4" />
        <g transform="rotate(-27)">
          <ellipse rx="177" ry="58" stroke="#d0b3ff" opacity=".5" />
          <circle cx="-177" r="4" fill="white" />
          <circle cx="169" cy="-17" r="3" fill={colors[tier]} />
        </g>
        <g transform="rotate(9)" stroke="#ead8ff" strokeWidth=".6" strokeLinejoin="round">
          <path d="M0-100 86-49 86 51 0 103-86 51-86-49Z" fill="url(#rw-face)" />
          <path d="M0-100 0-77-65-37-86-49Z M65 37 86 51 0 103 0 77Z" fill="url(#rw-light)" />
          <path d="M-86-49-65-37-65 37-86 51Z M65-37 86-49 0-100 0-77Z" fill="#563790" />
          <path d="M0-77 65-37 65 37 0 77-65 37-65-37Z" fill="url(#rw-dark)" />
          <path d="M-50-25H-24L-1 15-14 38ZM-15-25H8L-3-5ZM21-25H48L7 43H-20Z" fill="url(#rw-light)" />
        </g>
        {[
          [98, -88],
          [-94, 85],
          [128, 38],
          [-131, -34],
        ].map(([x, y], i) => (
          <path
            key={i}
            transform={`translate(${x} ${y}) scale(${1 - i * 0.16})`}
            d="M0-12Q1-1 10 0Q1 1 0 12Q-1 1-10 0Q-1-1 0-12"
            fill="white"
          />
        ))}
      </g>
    </svg>
  );
}

export function Rewards() {
  const [board, setBoard] = useState<Board>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState("");
  const [sharing, setSharing] = useState("");
  const [history, setHistory] = useState(false);
  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current;
    try {
      const data = await api<Board>("/v1/rewards");
      if (id === request.current) {
        setBoard(data);
        setError("");
        setSharing("");
      }
    } catch (e) {
      if (id === request.current) setError(e instanceof Error ? e.message : "Unable to load rewards.");
    }
  }, []);
  useEffect(() => {
    setInvite(new URLSearchParams(location.search).get("ref")?.slice(0, 32) ?? "");
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      clearInterval(timer);
      ++request.current;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  async function enroll() {
    setBusy(true);
    setError("");
    try {
      if (!board?.address) {
        await signInWithAdena();
        window.dispatchEvent(new Event("velport-session"));
      } else {
        await post("/v1/rewards/join", { invite });
        window.history.replaceState(null, "", "/app/rewards");
        setInvite("");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!board)
    return (
      <div className="page rewards">
        <h1>Rewards</h1>
        <p role="status">{error || "Loading the Onyx leaderboard…"}</p>
        {error && (
          <button className="btn-ghost" onClick={load}>
            Try again
          </button>
        )}
      </div>
    );
  const { rules, me, address, leaderboard } = board;
  const level = me?.tier ?? 0;
  const current = rules.tiers[level]!;
  const next = rules.tiers[level + 1];
  const points = me?.points ?? 0;
  const progress = next ? Math.max(0, ((points - current.start) * 100) / (next.start - current.start)) : 100;
  const url = me ? location.origin + "/app/rewards?ref=" + me.code : "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setSharing("Copied");
    } catch {
      setSharing("Select the link above to copy it.");
    }
  }
  return (
    <div className="page rewards">
      <div className="rw-heading">
        <div>
          <span className="eyebrow">Onyx testnet · Season 01</span>
          <h1>Rewards</h1>
        </div>
        <button className="btn-ghost" onClick={load} aria-label="Refresh rewards">
          <RefreshCw size={16} /> Refresh
        </button>
      </div>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      <div className="rw-grid">
        <section className="rw-card rw-hero">
          <Emblem tier={level} />
          <div className="rw-copy">
            <div className="rw-level" style={{ color: colors[level] }}>
              <Medal size={17} />
              {current.name} · +{current.boost}%
            </div>
            <h2>
              {number(points)} <span>pts</span>
            </h2>
            <div className="rw-stats">
              <span>
                Rank <b>{me?.rank ? "#" + number(me.rank) : "—"}</b>
              </span>
              <span>
                Swaps today{" "}
                <b>
                  {me?.today ?? 0} / {rules.daily}
                </b>
              </span>
            </div>
            <div
              className="rw-meter"
              role="progressbar"
              aria-label="Tier progress"
              aria-valuenow={Math.round(progress)}
            >
              <div style={{ width: progress + "%" }} />
            </div>
            <p>{next ? number(next.start - points) + " pts to " + next.name : "Highest tier reached"}</p>
          </div>
        </section>
        <section className="rw-card rw-invite">
          <h2>
            <Users size={20} /> {me ? "Invite friends" : "Join the season"}
          </h2>
          <p>
            Earn {rules.inviter}% of a friend’s base points. They get a {rules.friend}% boost on each eligible swap.
          </p>
          {me ? (
            <>
              <label>
                Personal invite link
                <input readOnly onFocus={(e) => e.target.select()} value={url} />
              </label>
              <button className="btn full" onClick={copy}>
                {sharing === "Copied" ? <Check size={16} /> : <Copy size={16} />}{" "}
                {sharing === "Copied" ? sharing : "Copy invite link"}
              </button>
              {sharing && sharing !== "Copied" && <small role="status">{sharing}</small>}
              <div className="rw-stats">
                <span>
                  Joined <b>{me.invited}</b>
                </span>
                <span>
                  Active <b>{me.active}</b>
                </span>
                <span>
                  Bonus <b>{number(me.referralPoints)} pts</b>
                </span>
              </div>
            </>
          ) : (
            <>
              <label>
                Invite code <small>Optional · only at signup</small>
                <input
                  value={invite}
                  maxLength={32}
                  placeholder="Enter a friend’s code"
                  spellCheck={false}
                  onChange={(e) => setInvite(e.target.value.trim())}
                />
              </label>
              <button className="btn full" onClick={enroll} disabled={busy}>
                {busy ? "Please wait…" : address ? "Join rewards" : "Sign in with Adena"}
                <ArrowUpRight size={17} />
              </button>
              <small>
                {address
                  ? address.slice(0, 8) +
                    "…" +
                    address.slice(-5) +
                    " · Joining shows a shortened wallet on the leaderboard."
                  : "Sign an ownership message, then join. No transaction fee."}
              </small>
            </>
          )}
        </section>
      </div>
      <section className="rw-card rw-track">
        <div className="spread">
          <h2>
            <Zap size={19} /> Tier progression
          </h2>
          <Link className="text-link" href="/app/swap">
            Swap on Onyx <ArrowUpRight size={15} />
          </Link>
        </div>
        <ol>
          {rules.tiers.map((t, i) => (
            <li key={t.name} aria-current={i === level ? "step" : undefined} style={{ color: colors[i] }}>
              <strong>
                <i /> {t.name}
              </strong>
              <b>+{t.boost}%</b>
              <span>{number(t.start)} pts</span>
            </li>
          ))}
        </ol>
      </section>
      <div className="rw-grid rw-bottom">
        <section className="rw-card rw-table">
          <div className="rw-tabs">
            <button aria-pressed={!history} onClick={() => setHistory(false)}>
              <Trophy size={17} /> Leaderboard
            </button>
            <button aria-pressed={history} onClick={() => setHistory(true)}>
              <History size={17} /> My points
            </button>
          </div>
          {history ? (
            me?.history.length ? (
              <ul>
                {me.history.map((h, i) => (
                  <li key={i}>
                    <span>
                      {h.reason}
                      <small>{new Date(h.at).toLocaleString()}</small>
                    </span>
                    {h.hash && (
                      <Link href={"/app/activity?tx=" + h.hash} className="text-link">
                        Receipt ↗
                      </Link>
                    )}
                    <b>+{h.points} pts</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rw-empty">
                {me
                  ? "Your points history starts with an eligible swap or referral."
                  : "Join rewards to start earning points."}
              </p>
            )
          ) : leaderboard.length ? (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Wallet</th>
                    <th>Tier</th>
                    <th>Points</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((row, i) => (
                    <tr key={i} data-me={row.you}>
                      <td>#{row.rank}</td>
                      <td>
                        {row.wallet}
                        {row.you && " · You"}
                      </td>
                      <td style={{ color: colors[row.tier] }}>{rules.tiers[row.tier]?.name}</td>
                      <td>{number(row.points)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <small>
                Top {leaderboard.length} of {number(board.participants)} ranked wallets · Ties share a rank
              </small>
            </>
          ) : (
            <div className="rw-empty">
              <Trophy size={28} />
              <strong>First place is open</strong>Rankings appear after the first eligible swap.
              <Link className="text-link" href="/app/swap">
                Open swap →
              </Link>
            </div>
          )}
        </section>
        <section className="rw-card rw-rules">
          <h2>
            <Gift size={19} /> How to earn
          </h2>
          <p>
            <b>+{rules.base} pts per swap</b>After you join, earn on the first {rules.daily} confirmed VELPORT swaps
            each day, including hosted and embedded purchases. Resets at midnight UTC.
          </p>
          <p>
            <b>Up to +8% per swap</b>Tier and friend boosts add to base points. A new tier starts with your next
            swap.{me?.referred && " Your friend boost is active."}
          </p>
          <p>
            <b>+{rules.inviter} pts per referred swap</b>Up to {rules.referralCap} bonuses per day from direct
            invites. Only successful swaps count.
          </p>
          <small>Testnet points have no cash value. No token or payout is promised.</small>
        </section>
      </div>
    </div>
  );
}
