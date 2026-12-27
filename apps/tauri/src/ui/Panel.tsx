import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionGlobalConfig, motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowLeft01Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  ComputerTerminal01Icon,
  ContainerIcon,
  Copy01Icon,
  GitBranchIcon,
  Globe02Icon,
  InformationCircleIcon,
  Link01Icon,
  MoreHorizontalIcon,
  NotificationSnooze01Icon,
  PencilEdit02Icon,
  PinIcon,
  PinOffIcon,
  RefreshIcon,
  RepeatIcon,
  Search01Icon,
  ShutDownIcon,
  StarIcon,
  StopCircleIcon,
  VisualStudioCodeIcon,
} from "@hugeicons/core-free-icons";
import { runtimeFor } from "./runtime";
import { Squircle, useSquircle } from "./squircle";
import type { AppSettings, CleanupMode, LinkExpiry, PortEntry, Sample, ScanState, SortOption, SystemMemory, TunnelInfo, UpdateInfo } from "./types";
import "./panel.css";

export interface Backend {
  scan(): void;
  kill(port: number, pid: number): Promise<void>;
  stopMany(ports: number[]): Promise<void>;
  restart(port: number): Promise<void>;
  snooze(port: number): void;
  openLink(url: string): void;
  installCli(): Promise<string>;
  openInEditor(path: string): Promise<void>;
  open(port: number): void;
  copy(text: string): void;
  rename(port: number, name: string): void;
  resetName(port: number): void;
  pin(port: number, pinned: boolean): void;
  startTunnel(port: number): void;
  stopTunnel(port: number): void;
  updateSettings(patch: Partial<AppSettings>): void;
  setLaunchAtLogin(enabled: boolean): void;
  installUpdate(): void;
  quit(): void;
}

export const IS_MAC = /Mac/i.test(navigator.userAgent);
const APP_NAME = "Roulette";
const APP_VERSION = "0.1.3";

const ease = [0.23, 1, 0.32, 1] as const;
const easeInOut = [0.645, 0.045, 0.355, 1] as const;
const exitT = { duration: 0.12, ease: [0.55, 0, 1, 0.45] } as const;
const hover = { duration: 0.1, ease: [0.23, 1, 0.32, 1] } as const;
const glide = { type: "spring", duration: 0.3, bounce: 0 } as const;
const swap = { type: "spring", duration: 0.35, bounce: 0 } as const;
const slide = { duration: 0.22, ease: easeInOut } as const;
const leadT = { duration: 0.15, ease } as const;
const NOTICE_MS = 5000;

const MENU_H = 320;
const SHORTCUT = IS_MAC ? "⌥⌘P" : "Ctrl Alt P";
const SETTINGS_MIN = 380;
const EDGE = 6;

export function I({ icon, size = 15, className = "", stroke = 1.6 }: { icon: IconSvgElement; size?: number; className?: string; stroke?: number }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} className={className} aria-hidden />;
}

export function Spark({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden className="sp-spark">
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <rect key={a} x="42" y="3" width="16" height="31" rx="8" fill="currentColor" transform={`rotate(${a} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r="9.5" fill="currentColor" />
    </svg>
  );
}

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="sp-kbd">
      {children === "/" ? (
        <svg width="6" height="10" viewBox="0 0 6 10" aria-label="/">
          <path d="M5 1 1 9" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" fill="none" />
        </svg>
      ) : (
        children
      )}
    </kbd>
  );
}

function Tool({ label, onClick, icon, tone }: { label: string; onClick?: () => void; icon: IconSvgElement; tone?: "danger" | "accent" | "star" | "cloud" | "cloud-on" }) {
  const shape = useSquircle<HTMLButtonElement>(8);
  return (
    <button
      ref={shape.ref}
      style={shape.style}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      aria-label={label}
      title={label}
      className={`sp-tool ${tone ? `is-${tone}` : ""}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={label}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={swap}
          className="sp-tool-icon"
        >
          <I icon={icon} size={15} className={tone === "star" ? "is-filled" : ""} />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

function formatUptime(seconds: number | null) {
  if (seconds === null || seconds < 0) return "";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function formatBytes(bytes: number | null) {
  if (bytes === null) return "";
  const mb = bytes / 1048576;
  if (mb < 1024) return `${Math.round(mb)} MB`;
  const gb = mb / 1024;
  return `${gb >= 10 ? Math.round(gb) : gb.toFixed(1)} GB`;
}

const GB = 1073741824;

function reasonText(e: PortEntry) {
  if (e.cleanup === "folder") return "Folder deleted";
  if (e.cleanup === "idle") return `Idle for ${formatUptime(e.idleSeconds)}`;
  if (e.protected) return "Database, kept unless you tick it";
  return null;
}

function alertText(e: PortEntry, settings: AppSettings) {
  if (e.attention === "memory") return `Using ${formatBytes(e.memoryBytes)}, over your ${settings.memoryAlertGb} GB limit`;
  if (e.attention === "growing") return "Grew 500 MB or more in 10 min";
  return null;
}

const SPAN = 10 * 60 * 1000;

function Chart({ label, value, samples, pick, limit, warn }: { label: string; value: string; samples: Sample[]; pick: "mem" | "cpu"; limit?: number; warn?: boolean }) {
  const W = 300;
  const H = 40;
  const now = samples.length ? samples[samples.length - 1].t : 0;
  const top = Math.max(...samples.map((s) => s[pick]), pick === "cpu" ? 10 : 64 * 1048576);
  const showLimit = limit !== undefined && limit > 0 && limit < top * 1.6;
  const max = Math.max(top, showLimit ? limit! : 0) * 1.12;
  const pts = samples.map((s) => [Math.max(0, W - ((now - s.t) / SPAN) * W), H - (s[pick] / max) * H] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <div className="sp-chart">
      <div className="sp-chart-head">
        <span>{label}</span>
        <span className={warn ? "sp-warn" : ""}>{value}</span>
      </div>
      {pts.length > 1 ? (
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="sp-chart-svg" aria-hidden>
          <path d={`${line} L${pts[pts.length - 1][0]} ${H} L${pts[0][0]} ${H} Z`} className="sp-chart-area" />
          {showLimit ? <line x1="0" x2={W} y1={H - (limit! / max) * H} y2={H - (limit! / max) * H} className="sp-chart-limit" vectorEffect="non-scaling-stroke" /> : null}
          <path d={line} className={`sp-chart-line ${warn ? "is-warn" : ""}`} vectorEffect="non-scaling-stroke" />
        </svg>
      ) : (
        <div className="sp-chart-empty">Collecting the last 10 minutes…</div>
      )}
    </div>
  );
}

const isDocker = (e: PortEntry) => e.container !== null || /^(com\.docker.*|docker|dockerd|docker-proxy|vpnkit|vpnkit-bridge|wslrelay)$/i.test(e.processName);

function RuntimeTile({ entry }: { entry: PortEntry }) {
  const rt = runtimeFor(entry.processName);
  return (
    <span title={`${rt.name} · ${entry.processName}`} className="sp-runtime">
      <img src={rt.logo} alt={rt.name} width={20} height={20} draggable={false} className={rt.dark ? `dark-${rt.dark}` : ""} />
    </span>
  );
}

function timeLeft(at: number | null) {
  if (at === null) return null;
  const m = Math.max(1, Math.ceil((at - Date.now()) / 60000));
  return m < 60 ? `${m}m left` : `${Math.floor(m / 60)}h ${m % 60}m left`;
}

const EXPIRY_LABEL: Record<LinkExpiry, string> = { "1h": "1 hour", "4h": "4 hours", never: "Never" };

function TunnelLine({ tunnel, copied, onCopy }: { tunnel: TunnelInfo | null; copied: boolean; onCopy: () => void }) {
  const key = !tunnel ? "none" : copied ? "copied" : tunnel.status;
  return (
    <div className={`sp-expand ${tunnel ? "is-open" : ""}`}>
      <div className="sp-expand-inner">
        {tunnel ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (tunnel.status === "live") onCopy();
            }}
            title={tunnel.status === "live" ? `Copy ${tunnel.url}` : tunnel.error ?? "Connecting to Cloudflare"}
            className={`sp-tunnel is-${tunnel.status} ${copied ? "is-copied" : ""}`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={key}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4, transition: exitT }}
                transition={{ duration: 0.2, ease }}
                className="sp-tunnel-text"
              >
                {tunnel.status === "error" ? (
                  <I icon={Alert02Icon} size={11} />
                ) : copied ? (
                  <I icon={CheckmarkCircle02Icon} size={11} />
                ) : tunnel.status === "live" ? (
                  <I icon={Globe02Icon} size={11} />
                ) : (
                  <span className="sp-pulse" />
                )}
                <span className="sp-truncate">
                  {tunnel.status === "error"
                    ? tunnel.error
                    : copied
                      ? "Copied link"
                      : tunnel.status === "live" && tunnel.url
                        ? tunnel.url.replace("https://", "")
                        : "Getting a public link… (up to 30s)"}
                </span>
                {tunnel.status === "live" && !copied && tunnel.expiresAt !== null ? <span className="sp-tunnel-left">{timeLeft(tunnel.expiresAt)}</span> : null}
              </motion.span>
            </AnimatePresence>
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Row({
  entry,
  selected,
  editing,
  copied,
  rowRef,
  onHover,
  onMenu,
  onEdit,
  onRename,
  onCopyLink,
  onKill,
  onOpen,
  cleaning,
  checked,
  alert,
  backend,
}: {
  entry: PortEntry;
  selected: boolean;
  editing: boolean;
  copied: boolean;
  rowRef: (el: HTMLDivElement | null) => void;
  onHover: () => void;
  onMenu: (e: React.MouseEvent) => void;
  onEdit: (on: boolean) => void;
  onRename: (value: string) => void;
  onCopyLink: () => void;
  onKill: () => void;
  onOpen: () => void;
  cleaning: boolean;
  checked: boolean;
  alert: string | null;
  backend: Backend;
}) {
  const tunnel = entry.tunnel;
  const sharing = tunnel !== null && tunnel.status !== "error";
  const terminating = entry.status === "terminating";
  const restarting = entry.status === "restarting";
  const done = useRef(false);
  const commit = (value: string) => {
    if (done.current) return;
    done.current = true;
    onRename(value);
  };
  const clickTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(clickTimer.current), []);
  const click = (e: React.MouseEvent) => {
    if (editing) return;
    clearTimeout(clickTimer.current);
    if (!cleaning && (e.target as HTMLElement).closest(".sp-name")) clickTimer.current = setTimeout(onOpen, 220);
    else onOpen();
  };
  const reason = cleaning ? reasonText(entry) : null;
  const actionsOn = selected && !cleaning && !terminating;
  const subKey = restarting ? "restart" : terminating ? "stop" : reason ? "reason" : entry.container ? "container" : entry.branch ? "branch" : "process";
  const subLine = restarting || terminating ? (
    <>
      <span className="sp-pulse" />
      <span className="sp-truncate">{restarting ? "Restarting…" : "Stopping…"}</span>
    </>
  ) : reason ? (
    <span className="sp-truncate">{reason}</span>
  ) : entry.container ? (
    <>
      <I icon={ContainerIcon} size={11} />
      <span className="sp-truncate">{entry.container.project ? `${entry.container.project} · ${entry.container.image}` : entry.container.image}</span>
    </>
  ) : entry.branch ? (
    <>
      <I icon={GitBranchIcon} size={11} />
      <span className="sp-truncate">{entry.branch}</span>
    </>
  ) : (
    <span className="sp-truncate">{entry.processName}</span>
  );
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: terminating ? 0.55 : restarting ? 0.6 : 1, height: "auto" }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.18, ease: easeInOut } }}
      transition={{ duration: 0.16, ease, layout: slide }}
      className="sp-row-wrap"
    >
      <div
        ref={rowRef}
        onMouseMove={onHover}
        onContextMenu={onMenu}
        onClick={click}
        className="sp-row"
        role={cleaning ? "checkbox" : undefined}
        aria-checked={cleaning ? checked : undefined}
      >
        <span className="sp-lead">
          <motion.span
            aria-hidden={cleaning}
            initial={false}
            animate={{ opacity: cleaning ? 0 : 1, scale: cleaning ? 0.8 : 1 }}
            transition={leadT}
          >
            <RuntimeTile entry={entry} />
          </motion.span>
          <motion.span
            aria-hidden
            initial={false}
            animate={{ opacity: cleaning ? 1 : 0, scale: cleaning ? 1 : 0.8 }}
            transition={leadT}
            className={`sp-check ${checked ? "is-on" : ""}`}
          >
            <svg viewBox="0 0 12 12" width="10" height="10">
              <path pathLength={1} className="sp-tick" d="M2.5 6.2 5 8.6l4.6-5.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.span>
        </span>

        <div className="sp-row-main">
          <div className="sp-row-title">
            {editing ? (
              <input
                className="sp-rename"
                defaultValue={entry.projectName}
                autoFocus
                onFocus={(e) => {
                  done.current = false;
                  e.currentTarget.select();
                }}
                onBlur={(e) => commit(e.currentTarget.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") commit(e.currentTarget.value);
                  if (e.key === "Escape") commit(entry.projectName);
                }}
                aria-label={`Rename port ${entry.port}. Leave empty to reset.`}
              />
            ) : (
              <span
                className="sp-name"
                onDoubleClick={() => {
                  if (cleaning) return;
                  clearTimeout(clickTimer.current);
                  onEdit(true);
                }}
                title={`Double-click to rename · detected as ${entry.detectedProjectName}`}
              >
                {entry.projectName}
              </span>
            )}
            <AnimatePresence initial={false}>
              {entry.pinned && !editing ? (
                <motion.span
                  key="pin"
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.5 }}
                  transition={{ duration: 0.16, ease }}
                  className="sp-pin-wrap"
                >
                  <I icon={StarIcon} size={11} stroke={2} className="sp-pin-star is-filled" />
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={subKey}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4, transition: exitT }}
              transition={{ duration: 0.18, ease }}
              className={`sp-row-sub ${subKey === "reason" && entry.cleanup ? "is-reason" : ""}`}
              title={subKey === "container" ? `Container ${entry.container!.id}` : undefined}
            >
              {subLine}
            </motion.div>
          </AnimatePresence>
          <TunnelLine tunnel={tunnel} copied={copied} onCopy={onCopyLink} />
        </div>

        <div className="sp-row-side">
          <motion.div initial={false} animate={{ opacity: actionsOn ? 0 : 1 }} transition={{ duration: 0.15, ease }} className="sp-row-meta">
            <span className="sp-port">{entry.port}</span>
            <span className="sp-uptime">
              {entry.memoryBytes !== null ? (
                <span className={entry.attention ? "sp-warn" : ""} title={alert ?? "Memory used by this server and what it started"}>
                  {formatBytes(entry.memoryBytes)}
                </span>
              ) : null}
              {entry.memoryBytes !== null && entry.uptimeSeconds !== null ? " · " : null}
              {formatUptime(entry.uptimeSeconds)}
            </span>
          </motion.div>
          <motion.div
            initial={false}
            animate={{ opacity: actionsOn ? 1 : 0, x: actionsOn ? 0 : 4 }}
            transition={{ duration: 0.15, ease }}
            className={`sp-row-actions ${actionsOn ? "" : "is-hidden"}`}
            inert={!actionsOn}
          >
            <Tool label={entry.pinned ? "Unpin" : "Pin to top"} onClick={() => backend.pin(entry.port, !entry.pinned)} icon={entry.pinned ? PinOffIcon : PinIcon} tone={entry.pinned ? "star" : undefined} />
            <Tool
              label={sharing ? "Stop sharing" : "Share via Cloudflare Tunnel"}
              onClick={() => (sharing ? backend.stopTunnel(entry.port) : backend.startTunnel(entry.port))}
              icon={sharing ? StopCircleIcon : Globe02Icon}
              tone={sharing ? "cloud-on" : "cloud"}
            />
            <Tool label={`Open localhost:${entry.port}  ↵`} onClick={() => backend.open(entry.port)} icon={ArrowUpRight01Icon} />
            <Tool label={entry.container ? "Stop container  ⌫" : "Kill  ⌫"} onClick={onKill} icon={CancelCircleIcon} tone="danger" />
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}

type MenuAction = "pin" | "rename" | "details" | "editor" | "url" | "port" | "share" | "unshare" | "public" | "open" | "restart" | "snooze" | "kill";

function Menu({ entry, up, maxHeight, onPick }: { entry: PortEntry; up: boolean; maxHeight: number; onPick: (a: MenuAction) => void }) {
  const tunnel = entry.tunnel;
  const sharing = tunnel !== null && tunnel.status !== "error";
  const item = (a: MenuAction, icon: IconSvgElement, label: string, hint?: string, danger?: boolean) => (
    <button key={a} type="button" onClick={() => onPick(a)} className={`sp-menu-item ${danger ? "is-danger" : ""}`}>
      <I icon={icon} size={14} />
      <span className="sp-menu-label">{label}</span>
      {hint ? <span className="sp-menu-hint">{hint}</span> : null}
    </button>
  );
  const sep = (k: string) => <div key={k} className="sp-sep" />;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: up ? 4 : -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: exitT }}
      transition={{ duration: 0.16, ease }}
      className={`sp-pop sp-menu ${up ? "from-bottom" : "from-top"}`}
    >
      <span aria-hidden className="sp-pop-shadow" />
      <Squircle radius={12} edge="var(--border)" className="sp-pop-body sp-menu-body" style={{ maxHeight }}>
        {item("pin", entry.pinned ? PinOffIcon : PinIcon, entry.pinned ? "Unpin" : "Pin to Top")}
        {item("rename", PencilEdit02Icon, "Rename…")}
        {item("details", InformationCircleIcon, "Details", "→")}
        {entry.cwd && !entry.container ? item("editor", VisualStudioCodeIcon, "Open in VS Code") : null}
        {sep("a")}
        {item("url", Link01Icon, "Copy URL")}
        {item("port", Copy01Icon, "Copy Port")}
        {sep("b")}
        {sharing ? item("unshare", StopCircleIcon, "Stop Sharing") : item("share", Globe02Icon, "Share via Cloudflare Tunnel")}
        {tunnel?.status === "live" ? item("public", Globe02Icon, "Copy Public URL") : null}
        {sep("c")}
        {item("open", ArrowUpRight01Icon, "Open in Browser", "↵")}
        {entry.container || entry.canRestart ? item("restart", RepeatIcon, entry.container ? "Restart Container" : "Restart") : null}
        {entry.attention ? item("snooze", NotificationSnooze01Icon, "Snooze Alert for 1 Hour") : null}
        {sep("d")}
        {item("kill", CancelCircleIcon, entry.container ? "Stop Container" : "Kill Server", "⌫", true)}
      </Squircle>
    </motion.div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="sp-toggle-row">
      <span>{label}</span>
      <span className={`sp-toggle ${on ? "is-on" : ""}`}>
        <motion.span className="sp-toggle-knob" initial={false} animate={{ x: on ? (IS_MAC ? 16 : 12) : 0 }} transition={{ type: "spring", duration: 0.25, bounce: 0 }} />
      </span>
    </button>
  );
}

function Segmented<T extends string | number>({ value, options, onChange, format = String }: { value: T; options: readonly T[]; onChange: (v: T) => void; format?: (v: T) => string }) {
  const id = useId();
  return (
    <Squircle radius={8} className="sp-seg" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button key={String(o)} type="button" onClick={() => onChange(o)} className={`sp-seg-item ${value === o ? "is-on" : ""}`}>
          {value === o ? <motion.span layoutId={`seg-${id}`} transition={glide} className="sp-seg-pill" /> : null}
          <span className="sp-seg-label">{format(o)}</span>
        </button>
      ))}
    </Squircle>
  );
}

const CLEANUP_LABEL: Record<CleanupMode, string> = { off: "Off", ask: "Ask", auto: "Automatic" };

function SettingsView({ settings, backend }: { settings: AppSettings; backend: Backend }) {
  const label = (t: string) => <div className="sp-set-label">{t}</div>;
  const [installed, setInstalled] = useState<{ ok: boolean; text: string } | null>(null);
  const install = () =>
    backend.installCli().then(
      (text) => setInstalled({ ok: true, text }),
      (e) => setInstalled({ ok: false, text: String(e) })
    );
  return (
    <div className="sp-settings-view">
      <Toggle label="Launch at Login" on={settings.launchAtLogin} onChange={(v) => backend.setLaunchAtLogin(v)} />
      <Toggle label={`Open with ${SHORTCUT}`} on={settings.shortcut} onChange={(v) => backend.updateSettings({ shortcut: v })} />
      <Toggle label="Notifications" on={settings.notifications} onChange={(v) => backend.updateSettings({ notifications: v })} />
      <Toggle label="Show diagnostics" on={settings.showDiagnostics} onChange={(v) => backend.updateSettings({ showDiagnostics: v })} />
      {label("Sort by")}
      <Segmented<SortOption> value={settings.sortBy} options={["port", "name", "uptime"] as const} onChange={(v) => backend.updateSettings({ sortBy: v })} />
      {label("Refresh every")}
      <Segmented<number>
        value={settings.refreshIntervalSeconds}
        options={[2, 5, 10, 30] as const}
        onChange={(v) => backend.updateSettings({ refreshIntervalSeconds: v })}
        format={(n) => `${n}s`}
      />
      {label("Warn when a server uses more than")}
      <Segmented<number> value={settings.memoryAlertGb} options={[1, 2, 4, 8, 0] as const} onChange={(v) => backend.updateSettings({ memoryAlertGb: v })} format={(n) => (n ? `${n} GB` : "Off")} />
      <Toggle label="Warn when memory keeps growing" on={settings.leakAlerts} onChange={(v) => backend.updateSettings({ leakAlerts: v })} />
      {label("Forgotten servers")}
      <Segmented<CleanupMode> value={settings.cleanup} options={["off", "ask", "auto"] as const} onChange={(v) => backend.updateSettings({ cleanup: v })} format={(v) => CLEANUP_LABEL[v]} />
      <div className="sp-set-hint">
        {settings.cleanup === "auto"
          ? "Stops servers that sit idle or whose folder is gone. Never databases, pinned, shared or growing servers."
          : settings.cleanup === "ask"
            ? "Sends a notification when a server sits idle or its folder is gone."
            : "Clean up still suggests them. Nothing happens on its own."}
      </div>
      {label("Idle means no CPU use for")}
      <Segmented<number> value={settings.idleHours} options={[1, 2, 4, 8] as const} onChange={(v) => backend.updateSettings({ idleHours: v })} format={(n) => `${n}h`} />
      {label("Shared links expire after")}
      <Segmented<LinkExpiry> value={settings.linkExpiry} options={["1h", "4h", "never"] as const} onChange={(v) => backend.updateSettings({ linkExpiry: v })} format={(v) => EXPIRY_LABEL[v]} />
      {label("Integrations")}
      <Toggle label="Link Claude Code, Codex, Conductor, Pane" on={settings.agentSessions} onChange={(v) => backend.updateSettings({ agentSessions: v })} />
      <Toggle label="Show pull requests (GitHub CLI)" on={settings.pullRequests} onChange={(v) => backend.updateSettings({ pullRequests: v })} />
      {label("Sharing")}
      <Squircle radius={10} className="sp-share-card">
        <I icon={Globe02Icon} size={14} className="sp-accent" />
        <div className="sp-share-text">
          <div className="sp-share-title">Cloudflare Tunnel</div>
          <div>Share gives a temporary trycloudflare.com link, no account needed. Uses your installed cloudflared.</div>
        </div>
      </Squircle>
      {label("Terminal")}
      <Squircle radius={10} className="sp-share-card">
        <I icon={ComputerTerminal01Icon} size={14} className="sp-accent" />
        <div className="sp-share-text">
          <div className="sp-share-title">roulette list</div>
          <div className={installed && !installed.ok ? "sp-error-text" : ""}>
            {installed ? installed.text : "Lists your servers in a terminal, or as JSON for scripts and coding agents."}
          </div>
        </div>
        <button type="button" className="sp-code-copy" onClick={install}>
          {installed?.ok ? "Installed" : "Install"}
        </button>
      </Squircle>
      <div className="sp-set-foot">
        {APP_NAME} {APP_VERSION}
      </div>
    </div>
  );
}

function Fact({ label, value, title, onClick, action }: { label: string; value: React.ReactNode; title?: string; onClick?: () => void; action?: React.ReactNode }) {
  return (
    <div className="sp-fact">
      <span className="sp-fact-label">{label}</span>
      {onClick ? (
        <button type="button" className="sp-fact-value is-link" title={title} onClick={onClick}>
          <span className="sp-truncate">{value}</span>
        </button>
      ) : (
        <span className="sp-fact-value sp-truncate" title={title}>
          {value}
        </span>
      )}
      {action}
    </div>
  );
}

function DetailView({
  entry,
  settings,
  backend,
  onBack,
  onKill,
  onCopy,
  onRestart,
  onEditor,
}: {
  entry: PortEntry | undefined;
  settings: AppSettings;
  backend: Backend;
  onBack: () => void;
  onKill: (e: PortEntry) => void;
  onCopy: (text: string, label: string) => void;
  onRestart: (port: number) => void;
  onEditor: (entry: PortEntry) => void;
}) {
  if (!entry) {
    return (
      <div className="sp-detail">
        <StateCard
          icon={<Spark size={17} />}
          title="This server stopped"
          action={
            <button type="button" onClick={onBack} className="sp-solid-btn">
              Back to all servers
            </button>
          }
        />
      </div>
    );
  }
  const alert = alertText(entry, settings);
  const folder = entry.cwd;
  const restartable = entry.container !== null || entry.canRestart;
  return (
    <div className="sp-detail">
      <div className="sp-detail-head">
        <Tool label="Back  esc" onClick={onBack} icon={ArrowLeft01Icon} />
        <RuntimeTile entry={entry} />
        <div className="sp-detail-title">
          <span className="sp-name">{entry.projectName}</span>
          <span className="sp-detail-port">:{entry.port}</span>
        </div>
        <div className="sp-detail-actions">
          <Tool label={`Open localhost:${entry.port}  ↵`} onClick={() => backend.open(entry.port)} icon={ArrowUpRight01Icon} />
          {restartable ? <Tool label={entry.container ? "Restart container" : "Restart"} onClick={() => onRestart(entry.port)} icon={RepeatIcon} /> : null}
          <Tool label={entry.container ? "Stop container  ⌫" : "Stop  ⌫"} onClick={() => onKill(entry)} icon={CancelCircleIcon} tone="danger" />
        </div>
      </div>

      {alert ? (
        <div className="sp-alert" role="status">
          <I icon={Alert02Icon} size={13} />
          <span className="sp-alert-text sp-truncate">{alert}</span>
          <button type="button" className="sp-alert-btn" onClick={() => backend.snooze(entry.port)}>
            Snooze 1h
          </button>
        </div>
      ) : null}

      {entry.memoryBytes !== null ? (
        <div className="sp-charts">
          <Chart
            label="Memory"
            value={formatBytes(entry.memoryBytes)}
            samples={entry.history}
            pick="mem"
            limit={settings.memoryAlertGb * GB}
            warn={entry.attention !== null}
          />
          <Chart label="CPU" value={`${Math.round(entry.cpuPercent ?? 0)}%`} samples={entry.history} pick="cpu" />
        </div>
      ) : null}

      <div className="sp-facts">
        {entry.status === "restarting" ? <Fact label="Status" value="Restarting…" /> : null}
        {folder ? (
          <Fact
            label="Folder"
            value={folder}
            title={`${folder}\nClick to copy`}
            onClick={() => onCopy(folder, "folder")}
            action={!entry.container && !entry.folderMissing ? <Tool label="Open in VS Code" onClick={() => onEditor(entry)} icon={VisualStudioCodeIcon} /> : null}
          />
        ) : null}
        {entry.folderMissing ? <Fact label="" value={<span className="sp-warn">This folder no longer exists</span>} /> : null}
        {entry.command ? <Fact label="Command" value={entry.command} title={`${entry.command}\nClick to copy`} onClick={() => onCopy(entry.command!, "command")} /> : null}
        {entry.container ? <Fact label="Image" value={entry.container.image} title={`Container ${entry.container.id}`} /> : null}
        {entry.branch ? <Fact label="Branch" value={entry.branch} /> : null}
        {entry.pullRequest ? (
          <Fact
            label="Pull request"
            value={`#${entry.pullRequest.number} ${entry.pullRequest.title}`}
            title={`${entry.pullRequest.state} · ${entry.pullRequest.url}`}
            onClick={() => backend.openLink(entry.pullRequest!.url)}
          />
        ) : null}
        {entry.session ? (
          <Fact
            label={entry.session.kind}
            value={entry.session.title ?? `Session ${entry.session.id.slice(0, 8)}`}
            title={`${entry.session.kind} session ${entry.session.id}\nClick to copy the command that resumes it`}
            onClick={() => onCopy(entry.session!.resume, "resume command")}
          />
        ) : null}
        {entry.workspace ? (
          <Fact
            label={entry.workspace.app}
            value={entry.workspace.name}
            title={entry.workspace.link ? `Open this ${entry.workspace.app} terminal` : `${entry.workspace.app} workspace`}
            onClick={entry.workspace.link ? () => backend.openLink(entry.workspace!.link!) : undefined}
          />
        ) : null}
        {entry.uptimeSeconds !== null ? <Fact label="Running" value={formatUptime(entry.uptimeSeconds)} /> : null}
        {!entry.container ? <Fact label="Process" value={`${entry.processName} · pid ${entry.pid}`} /> : null}
      </div>

      {entry.processes.length > 1 ? (
        <>
          <div className="sp-set-label sp-detail-label">Processes</div>
          <div className="sp-procs">
            {entry.processes.map((p) => (
              <div key={p.pid} className="sp-proc">
                <span className="sp-truncate">{p.name}</span>
                <span className="sp-proc-pid">{p.pid}</span>
                <span className="sp-proc-mem">{formatBytes(p.memory)}</span>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function MemoryBar({ memory }: { memory: SystemMemory }) {
  const total = memory.total || 1;
  const servers = Math.min(memory.servers, memory.used);
  const other = Math.max(0, memory.used - servers);
  const free = Math.max(0, memory.total - memory.used);
  return (
    <div className="sp-mem" title={`RAM on this machine: ${formatBytes(memory.total)}`}>
      <div className="sp-mem-bar">
        <span className="is-servers" style={{ width: `${(servers / total) * 100}%` }} />
        <span className="is-other" style={{ width: `${(other / total) * 100}%` }} />
      </div>
      <div className="sp-mem-line">
        <span className="sp-mem-key">
          <i className="is-servers" />
          Servers {formatBytes(servers)}
        </span>
        <span className="sp-mem-key">
          <i className="is-other" />
          Other apps {formatBytes(other)}
        </span>
        <span className="sp-mem-key">
          <i />
          Free {formatBytes(free)}
        </span>
      </div>
    </div>
  );
}

const rollVariants = {
  initial: (d: number) => ({ opacity: 0, y: 6 * d }),
  animate: { opacity: 1, y: 0 },
  exit: (d: number) => ({ opacity: 0, y: -6 * d }),
};

function RollCount({ value }: { value: number }) {
  const last = useRef(value);
  const dir = value >= last.current ? 1 : -1;
  useEffect(() => {
    last.current = value;
  }, [value]);
  return (
    <span className="sp-roll">
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.span
          key={value}
          custom={dir}
          variants={rollVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={{ duration: 0.18, ease }}
          className="sp-roll-digit"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

const viewIn = (dir: 1 | -1) => ({ opacity: 0, x: 8 * dir });
const viewOut = (dir: 1 | -1) => ({ opacity: 0, x: 8 * dir, transition: { duration: 0.1, ease: [0.55, 0, 1, 0.45] as const } });
const viewShown = { opacity: 1, x: 0, transition: { duration: 0.2, ease, delay: 0.05 } };
const viewNow = { opacity: 1, x: 0, transition: { duration: 0 } };
const viewGone = { opacity: 0, transition: { duration: 0 } };

function StateCard({ icon, title, text, action }: { icon: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="sp-state">
      <span className="sp-state-icon">{icon}</span>
      <span className="sp-state-title">{title}</span>
      {text ? <span className="sp-state-text">{text}</span> : null}
      {action}
    </div>
  );
}

function installCommand() {
  const ua = navigator.userAgent;
  if (/Mac/i.test(ua)) return { os: "macOS", command: "brew install cloudflared" };
  if (/Win/i.test(ua)) return { os: "Windows", command: "winget install --id Cloudflare.cloudflared" };
  return {
    os: "Linux",
    command: "curl -fsSL -o cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb && sudo dpkg -i cloudflared.deb",
  };
}
const CLOUDFLARED_DOWNLOADS = "https://developers.cloudflare.com/tunnel/downloads/";

function InstallSheet({ onCopy, onClose }: { onCopy: (text: string) => void; onClose: () => void }) {
  const { os, command } = useMemo(installCommand, []);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = (text: string) => {
    onCopy(text);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1400);
  };
  return (
    <motion.div
      className="sp-sheet"
      role="dialog"
      aria-label="Cloudflare Tunnel is not installed"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: exitT }}
      transition={{ duration: 0.18, ease }}
      onClick={onClose}
    >
      <motion.div
        className="sp-sheet-card"
        initial={{ opacity: 0, y: 10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 6, scale: 0.98, transition: exitT }}
        transition={{ duration: 0.24, ease }}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="sp-sheet-icon">
          <I icon={Globe02Icon} size={16} />
        </span>
        <div className="sp-sheet-title">Cloudflare Tunnel isn’t installed</div>
        <div className="sp-sheet-text">Share uses cloudflared to make the public link. Install it once, then press Share again. On {os}, run:</div>
        <div className="sp-code">
          <code>{command}</code>
          <button type="button" className="sp-code-copy" onClick={() => copy(command)} aria-label="Copy the command">
            <I icon={copied ? CheckmarkCircle02Icon : Copy01Icon} size={13} />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <button type="button" className="sp-sheet-link" onClick={() => copy(CLOUDFLARED_DOWNLOADS)}>
          Or copy the download page link
        </button>
        <button type="button" className="sp-solid-btn sp-sheet-done" onClick={onClose}>
          Done
        </button>
      </motion.div>
    </motion.div>
  );
}

export function Panel({
  state,
  settings,
  backend,
  apiError,
  panelRef,
  update = null,
}: {
  state: ScanState;
  settings: AppSettings;
  update?: UpdateInfo | null;
  backend: Backend;
  apiError: string | null;
  panelRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ port: number; x: number; y: number; up: boolean; maxHeight: number } | null>(null);
  const [view, setView] = useState<"list" | "settings" | "detail">("list");
  const [detailPort, setDetailPort] = useState<number | null>(null);
  const [cleaning, setCleaning] = useState<Set<number> | null>(null);
  const [instant, setInstant] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [copiedPort, setCopiedPort] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [spin, setSpin] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const lastUpdate = useRef(update);
  if (update) lastUpdate.current = update;
  const shownUpdate = update ?? lastUpdate.current;
  const viaKeys = useRef(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reduce = useReducedMotion();
  useEffect(() => {
    MotionGlobalConfig.skipAnimations = !!reduce;
  }, [reduce]);

  const say = (t: string) => {
    setNote(t);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), 1600);
  };
  const [notice, setNotice] = useState<{ id: number; text: string } | null>(null);
  const [noticeHover, setNoticeHover] = useState(false);
  const noticeId = useRef(0);
  const noticeLeft = useRef(NOTICE_MS);
  useEffect(() => {
    noticeLeft.current = NOTICE_MS;
  }, [notice?.id]);
  useEffect(() => {
    if (!notice || noticeHover) return;
    const started = Date.now();
    const timer = setTimeout(() => setNotice(null), noticeLeft.current);
    return () => {
      clearTimeout(timer);
      noticeLeft.current -= Date.now() - started;
    };
  }, [notice, noticeHover]);
  const fail = (e: unknown) => setNotice({ id: ++noticeId.current, text: String(e) });
  const dismissNotice = () => {
    setNotice(null);
    setNoticeHover(false);
  };
  const kill = (entry: PortEntry) => {
    if (entry.status === "terminating") return;
    if (isDocker(entry) && !entry.container) say("Held by Docker itself");
    else backend.kill(entry.port, entry.pid).catch(fail);
  };
  const openEditor = (entry: PortEntry) => {
    if (!entry.cwd) return;
    say("Opening in VS Code");
    backend.openInEditor(entry.cwd).catch(fail);
  };
  const restart = (port: number) => {
    say(`Restarting :${port}`);
    backend.restart(port).catch(fail);
  };
  const selectable = (e: PortEntry) => !isDocker(e) || e.container !== null;
  const startCleaning = () => {
    setMenu(null);
    setCleaning(new Set(state.entries.filter((e) => e.cleanup && !e.attention && selectable(e)).map((e) => e.port)));
  };
  const toggleClean = (port: number) =>
    setCleaning((cur) => {
      if (!cur) return cur;
      const next = new Set(cur);
      if (next.has(port)) next.delete(port);
      else next.add(port);
      return next;
    });
  const stopCleaned = () => {
    if (!cleaning?.size) return;
    const ports = [...cleaning].filter((p) => state.entries.some((e) => e.port === p));
    backend.stopMany(ports).catch(fail);
    say(`Stopping ${ports.length} ${ports.length === 1 ? "server" : "servers"}`);
    setCleaning(null);
  };
  const copy = (text: string, label = text) => {
    backend.copy(text);
    say(`Copied ${label}`);
  };
  const copyLink = (entry: PortEntry) => {
    if (!entry.tunnel?.url) return;
    backend.copy(entry.tunnel.url);
    setCopiedPort(entry.port);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopiedPort(null), 1500);
  };
  useEffect(
    () => () => {
      clearTimeout(noteTimer.current);
      clearTimeout(copiedTimer.current);
    },
    []
  );

  const liveSeen = useRef(new Set<string>());
  useEffect(() => {
    for (const e of state.entries) {
      const url = e.tunnel?.status === "live" ? e.tunnel.url : null;
      if (url && !liveSeen.current.has(url)) {
        liveSeen.current.add(url);
        say(`:${e.port} is live`);
      }
    }
  }, [state.entries]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? state.entries.filter(
          (e) =>
            e.projectName.toLowerCase().includes(q) ||
            String(e.port).includes(q) ||
            e.branch.toLowerCase().includes(q) ||
            (e.container?.image.toLowerCase().includes(q) ?? false)
        )
      : state.entries;
    const by: Record<SortOption, (a: PortEntry, b: PortEntry) => number> = {
      port: (a, b) => a.port - b.port,
      name: (a, b) => a.projectName.localeCompare(b.projectName),
      uptime: (a, b) => (b.uptimeSeconds ?? -1) - (a.uptimeSeconds ?? -1),
    };
    return [...list].sort(by[settings.sortBy] ?? by.port);
  }, [state.entries, query, settings.sortBy]);
  const pinned = shown.filter((e) => e.pinned);
  const running = shown.filter((e) => !e.pinned);
  const ordered = [...pinned, ...running];

  const rename = (port: number, value: string) => {
    setEditing(null);
    const entry = state.entries.find((e) => e.port === port);
    const next = value.trim();
    if (!entry || next === entry.projectName) return;
    if (!next || next === entry.detectedProjectName) backend.resetName(port);
    else backend.rename(port, next);
  };

  const stateRef = useRef({ ordered, sel, editing, view, cleaning, detailPort, entries: state.entries });
  stateRef.current = { ordered, sel, editing, view, cleaning, detailPort, entries: state.entries };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { ordered: list, sel: cur, editing: ed, view: v, cleaning: cl, detailPort: dp, entries } = stateRef.current;
      if (ed !== null) return;
      if (v === "settings") {
        if (e.key === "Escape") showView("list", true);
        return;
      }
      if (v === "detail") {
        const entry = entries.find((s) => s.port === dp);
        if (e.key === "Escape" || e.key === "ArrowLeft") showView("list", true);
        else if (e.key === "Enter" && entry) backend.open(entry.port);
        else if ((e.key === "Backspace" || e.key === "Delete") && entry) {
          kill(entry);
          showView("list", true);
        }
        return;
      }
      const idx = list.findIndex((s) => s.port === cur);
      const typing = document.activeElement === search.current;
      if (cl && e.key === "Escape") {
        setCleaning(null);
        return;
      }
      if (cl && e.key === " " && cur !== null && !typing) {
        e.preventDefault();
        const entry = list.find((s) => s.port === cur);
        if (entry && selectable(entry)) toggleClean(cur);
        return;
      }
      if (e.key === "ArrowRight" && cur !== null && !cl && !typing) {
        e.preventDefault();
        openDetail(cur, true);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const next = e.key === "ArrowDown" ? Math.min(list.length - 1, idx + 1) : Math.max(0, idx < 0 ? 0 : idx - 1);
        viaKeys.current = true;
        if (list[next]) setSel(list[next].port);
      } else if (e.key === "Enter" && cur !== null) {
        e.preventDefault();
        backend.open(cur);
      } else if ((e.key === "Backspace" || e.key === "Delete") && cur !== null && !typing && !cl) {
        e.preventDefault();
        const entry = list.find((s) => s.port === cur);
        if (entry) kill(entry);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        search.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "r") {
        e.preventDefault();
        setSpin((n) => n + 1);
        backend.scan();
      } else if (e.key === "Escape") {
        setQuery("");
        setMenu(null);
        search.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [backend]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  const listRef = useRef<HTMLDivElement>(null);
  const rowEls = useRef(new Map<number, HTMLDivElement>());
  const [hl, setHl] = useState({ y: 0, h: 48, on: false, snap: true, moved: false });
  const lastSel = useRef<number | null>(null);
  const [settled, setSettled] = useState(0);
  const layoutKey = ordered.map((s) => `${s.port}:${s.tunnel?.status ?? ""}`).join(",");
  useLayoutEffect(() => {
    const el = sel !== null ? rowEls.current.get(sel) : undefined;
    const list = listRef.current;
    if (!el || !list) {
      setHl((h) => (h.on ? { ...h, on: false } : h));
      return;
    }
    const moved = lastSel.current === sel;
    lastSel.current = sel;
    const measure = (resized: boolean) => {
      let y = 0;
      for (let n: HTMLElement | null = el; n && n !== list; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
      const h = el.offsetHeight;
      setHl((prev) => (prev.on && prev.y === y && prev.h === h ? prev : { y, h, on: true, snap: !prev.on || resized, moved }));
    };
    measure(false);
    const ro = new ResizeObserver(() => measure(true));
    ro.observe(el);
    ro.observe(list);
    return () => ro.disconnect();
  }, [sel, layoutKey, settled]);

  const menuEntry = menu ? state.entries.find((e) => e.port === menu.port) : undefined;
  const openMenu = (entry: PortEntry, e: React.MouseEvent) => {
    e.preventDefault();
    viaKeys.current = false;
    setSel(entry.port);
    const r = panelRef.current!.getBoundingClientRect();
    const y = e.clientY - r.top + 4;
    const room = r.height - EDGE * 2;
    const h = Math.min(MENU_H, room);
    let top = y;
    let up = false;
    if (y + h > r.height - EDGE) {
      up = y - 8 - h >= EDGE;
      top = up ? y - 8 - h : Math.max(EDGE, r.height - EDGE - h);
    }
    setMenu({ port: entry.port, x: Math.max(EDGE, Math.min(e.clientX - r.left, r.width - 220)), y: top, up, maxHeight: h });
  };
  const pick = (a: MenuAction) => {
    const entry = menuEntry;
    setMenu(null);
    if (!entry) return;
    if (a === "pin") backend.pin(entry.port, !entry.pinned);
    if (a === "rename") setEditing(entry.port);
    if (a === "url") copy(`http://localhost:${entry.port}`);
    if (a === "port") copy(String(entry.port), `:${entry.port}`);
    if (a === "share") backend.startTunnel(entry.port);
    if (a === "unshare") backend.stopTunnel(entry.port);
    if (a === "public") copyLink(entry);
    if (a === "open") backend.open(entry.port);
    if (a === "details") openDetail(entry.port);
    if (a === "editor") openEditor(entry);
    if (a === "restart") restart(entry.port);
    if (a === "snooze") backend.snooze(entry.port);
    if (a === "kill") kill(entry);
  };

  const bodyInner = useRef<HTMLDivElement>(null);
  const [bodyH, setBodyH] = useState<number | "auto">("auto");
  useLayoutEffect(() => {
    const el = bodyInner.current;
    if (!el) return;
    const measure = () => setBodyH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const switchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(switchTimer.current), []);
  const [settingsH, setSettingsH] = useState(SETTINGS_MIN);
  function showView(next: "list" | "settings" | "detail", viaKey = false) {
    if (next !== "list" && view === "list") setSettingsH(Math.max(SETTINGS_MIN, bodyInner.current?.offsetHeight ?? 0));
    setMenu(null);
    setCleaning(null);
    if (next !== "list" || !viaKey) setSel(null);
    setInstant(viaKey);
    setSwitching(true);
    setView(next);
    clearTimeout(switchTimer.current);
    switchTimer.current = setTimeout(() => setSwitching(false), 320);
  }
  function openDetail(port: number, viaKey = false) {
    setDetailPort(port);
    showView("detail", viaKey);
    if (viaKey) {
      viaKeys.current = true;
      setSel(port);
    }
  }

  const section = (key: string, label: string) => (
    <motion.div
      key={key}
      layout="position"
      initial={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
      animate={{ opacity: 1, height: "auto", paddingTop: 12, paddingBottom: 4 }}
      exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, transition: { duration: 0.18, ease: easeInOut } }}
      transition={{ duration: 0.16, ease, layout: slide }}
      className="sp-section"
    >
      {label}
    </motion.div>
  );

  const row = (entry: PortEntry) => (
    <Row
      key={entry.port}
      entry={entry}
      backend={backend}
      selected={sel === entry.port && editing !== entry.port}
      editing={editing === entry.port}
      copied={copiedPort === entry.port}
      rowRef={(el) => {
        if (el) rowEls.current.set(entry.port, el);
        else rowEls.current.delete(entry.port);
      }}
      onHover={() => {
        viaKeys.current = false;
        if (!menu) setSel(entry.port);
      }}
      onMenu={(e) => openMenu(entry, e)}
      onEdit={(on) => setEditing(on ? entry.port : null)}
      onRename={(v) => rename(entry.port, v)}
      onCopyLink={() => copyLink(entry)}
      onKill={() => kill(entry)}
      onOpen={() => {
        if (!cleaning) openDetail(entry.port);
        else if (selectable(entry)) toggleClean(entry.port);
      }}
      cleaning={cleaning !== null}
      checked={cleaning?.has(entry.port) ?? false}
      alert={alertText(entry, settings)}
    />
  );

  const missingCloudflared = state.entries.filter((e) => e.tunnel?.status === "error" && /not installed/i.test(e.tunnel.error ?? ""));
  const [sheetClosed, setSheetClosed] = useState(false);
  useEffect(() => {
    if (!missingCloudflared.length) setSheetClosed(false);
  }, [missingCloudflared.length]);
  const showInstall = missingCloudflared.length > 0 && !sheetClosed;
  const closeInstall = () => {
    setSheetClosed(true);
    missingCloudflared.forEach((e) => backend.stopTunnel(e.port));
  };

  const error = apiError ?? (state.lastError && state.entries.length === 0 ? state.lastError : null);
  const selected = ordered.find((e) => e.port === sel) ?? ordered[0] ?? null;
  const shared = state.entries.filter((e) => e.tunnel?.status === "live").length;
  const canClean = state.entries.some(selectable);
  const suggested = state.entries.filter((e) => e.cleanup && !e.attention && selectable(e)).length;
  const allPicked = cleaning !== null && state.entries.filter(selectable).every((e) => cleaning.has(e.port));
  const detailEntry = state.entries.find((e) => e.port === detailPort);
  const viewT = instant ? { duration: 0 } : { duration: 0.2, ease };

  return (
    <div
      ref={panelRef}
      className={`sp-panel ${IS_MAC ? "is-mac" : ""}`}
      style={showInstall ? { minHeight: 290 } : undefined}
      onMouseLeave={() => !menu && setSel(null)}
    >
      <div className="sp-header">
        <div className="sp-brand">
          <Spark size={14} />
          <span className="sp-brand-text">
            <span className="sp-brand-name">{APP_NAME}</span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={note ?? (view !== "list" ? view : cleaning ? "cleaning" : "count")}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3, transition: exitT }}
                transition={{ duration: 0.18, ease }}
                className={`sp-brand-count ${note ? "is-note" : ""}`}
                role={note ? "status" : undefined}
              >
                {note ??
                  (view === "settings" ? "Settings" : view === "detail" ? "Details" : cleaning ? `${cleaning.size} selected` : <><RollCount value={state.entries.length} /> running</>)}
              </motion.span>
            </AnimatePresence>
          </span>
        </div>
        <div className="sp-header-actions">
          <AnimatePresence initial={false} mode="popLayout">
            {cleaning && view === "list" ? (
              <motion.button
                key="cancel"
                type="button"
                onClick={() => setCleaning(null)}
                className="sp-text-btn"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: exitT }}
                transition={{ duration: 0.15, ease }}
                title="Leave clean up  esc"
              >
                Cancel
              </motion.button>
            ) : canClean && view === "list" ? (
              <motion.button
                key="clean"
                type="button"
                onClick={startCleaning}
                className="sp-text-btn"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: exitT }}
                transition={{ duration: 0.15, ease }}
                title={suggested ? `${suggested} ${suggested === 1 ? "server looks" : "servers look"} forgotten` : "Pick servers to stop"}
              >
                Clean up
                {suggested ? <span className="sp-badge">{suggested}</span> : null}
              </motion.button>
            ) : null}
          </AnimatePresence>
          <button
            type="button"
            aria-label="Refresh"
            title="Refresh  Ctrl R"
            onClick={() => {
              setSpin((n) => n + 1);
              backend.scan();
            }}
            className="sp-tool"
          >
            <motion.span animate={{ rotate: spin * 360 }} transition={{ duration: 0.5, ease }} className="sp-tool-icon">
              <I icon={RefreshIcon} size={15} />
            </motion.span>
          </button>
          <Tool label={`Quit ${APP_NAME}`} onClick={() => backend.quit()} icon={ShutDownIcon} />
          <Tool
            label={view === "settings" ? "Close settings  esc" : "Settings"}
            onClick={() => showView(view === "settings" ? "list" : "settings")}
            icon={view === "settings" ? Cancel01Icon : MoreHorizontalIcon}
          />
        </div>
      </div>

      <motion.div
        className="sp-body"
        initial={false}
        animate={{ height: bodyH }}
        transition={switching && !instant ? { duration: 0.25, ease: easeInOut } : { duration: 0 }}
      >
        <div ref={bodyInner} className="sp-body-inner">
          <AnimatePresence mode="popLayout" initial={false}>
            {view === "settings" ? (
              <motion.div key="settings" className="sp-settings-frame" style={{ height: settingsH }} initial={viewIn(1)} animate={instant ? viewNow : viewShown} exit={instant ? viewGone : viewOut(1)} transition={viewT}>
                <SettingsView settings={settings} backend={backend} />
              </motion.div>
            ) : view === "detail" ? (
              <motion.div key="detail" className="sp-settings-frame" style={{ height: settingsH }} initial={viewIn(1)} animate={instant ? viewNow : viewShown} exit={instant ? viewGone : viewOut(1)} transition={viewT}>
                <DetailView
                  entry={detailEntry}
                  settings={settings}
                  backend={backend}
                  onBack={() => showView("list")}
                  onKill={(e) => {
                    kill(e);
                    showView("list");
                  }}
                  onCopy={(text, label) => copy(text, label)}
                  onRestart={restart}
                  onEditor={openEditor}
                />
              </motion.div>
            ) : (
              <motion.div key="list" initial={viewIn(-1)} animate={instant ? viewNow : viewShown} exit={instant ? viewGone : viewOut(-1)} transition={viewT}>
      <div className={`sp-expand ${update ? "is-open" : ""}`} aria-hidden={!update} inert={!update}>
        <div className="sp-expand-inner">
          {shownUpdate ? (
            <div className="sp-update">
              <I icon={RefreshIcon} size={13} />
              <span className="sp-truncate">
                {APP_NAME} {shownUpdate.version} is available
              </span>
              <button type="button" className="sp-update-btn" disabled={shownUpdate.installing} onClick={() => backend.installUpdate()}>
                {shownUpdate.manual ? "Download" : shownUpdate.installing ? "Updating…" : "Restart to update"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <div className="sp-search-wrap">
        <label className="sp-search">
          <I icon={Search01Icon} size={14} className="sp-ter" />
          <input
            ref={search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search servers"
            spellCheck={false}
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear" className="sp-clear">
              ×
            </button>
          ) : (
            <Kbd>/</Kbd>
          )}
        </label>
      </div>

      <div ref={listRef} className="sp-list">
        <motion.span
          aria-hidden
          className="sp-highlight"
          initial={false}
          animate={{ y: hl.y, height: hl.h, opacity: hl.on ? 1 : 0 }}
          transition={
            hl.snap || viaKeys.current
              ? { y: { duration: 0 }, height: { duration: 0 }, opacity: { duration: viaKeys.current ? 0 : 0.08 } }
              : { y: hl.moved ? slide : hover, height: hover, opacity: { duration: 0.08 } }
          }
        />
        {error ? (
          <StateCard
            icon={<I icon={Alert02Icon} size={17} />}
            title="Scan failed"
            text={error}
            action={
              <button type="button" onClick={() => backend.scan()} className="sp-solid-btn">
                Try again
              </button>
            }
          />
        ) : state.entries.length === 0 && state.isScanning ? (
          <StateCard icon={<span className="sp-spinner" />} title="Looking for dev servers…" />
        ) : state.entries.length === 0 ? (
          <StateCard icon={<Spark size={17} />} title="No dev servers running" text="Start one in any terminal and it appears here." />
        ) : ordered.length === 0 ? (
          <div className="sp-nomatch">No server matches “{query}”.</div>
        ) : (
          <>
            <AnimatePresence initial={false} onExitComplete={() => setSettled((n) => n + 1)}>
              {section("section-top", pinned.length ? "Pinned" : "All servers")}
              {pinned.map(row)}
              {pinned.length && running.length ? section("section-running", "Running") : null}
              {running.map(row)}
            </AnimatePresence>
          </>
        )}
      </div>

      <div className={`sp-expand ${cleaning ? "is-open" : ""}`} aria-hidden={!cleaning}>
        <div className="sp-expand-inner">
          <div className="sp-cleanbar">
            <button
              type="button"
              className="sp-text-btn"
              tabIndex={cleaning ? 0 : -1}
              onClick={() => setCleaning(allPicked ? new Set() : new Set(state.entries.filter(selectable).map((e) => e.port)))}
            >
              {allPicked ? "Select none" : "Select all"}
            </button>
            <button type="button" className="sp-danger-btn" tabIndex={cleaning ? 0 : -1} disabled={!cleaning?.size} onClick={stopCleaned}>
              {cleaning?.size ? `Stop ${cleaning.size} ${cleaning.size === 1 ? "server" : "servers"}` : "Pick servers to stop"}
            </button>
          </div>
        </div>
      </div>

      {state.memory ? (
        <div className={`sp-expand ${state.entries.length > 0 && !cleaning ? "is-open" : ""}`} aria-hidden={!!cleaning}>
          <div className="sp-expand-inner">
            <MemoryBar memory={state.memory} />
          </div>
        </div>
      ) : null}

      <div className={`sp-expand ${settings.showDiagnostics ? "is-open" : ""}`} aria-hidden={!settings.showDiagnostics}>
        <div className="sp-expand-inner">
          <div className="sp-diag">
            <div className="sp-diag-line">
              <span>
                {state.diagnostics?.dataSource ?? "—"} · {state.entries.length} ports · {state.diagnostics?.durationMs ?? 0}ms
              </span>
              <span>
                {shared} shared · every {settings.refreshIntervalSeconds}s
              </span>
            </div>
            {selected ? (
              <>
                <div className="sp-diag-line">
                  <span>process</span>
                  <span className="sp-truncate">
                    {selected.container ? `container ${selected.container.id.slice(0, 12)} · ${selected.container.image}` : `${selected.processName} · pid ${selected.pid}`}
                  </span>
                </div>
                <div className="sp-diag-line">
                  <span>cwd</span>
                  <span className="sp-truncate" title={selected.cwd ?? ""}>
                    {selected.cwd ?? "—"}
                  </span>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      <AnimatePresence>
        {notice ? (
          <motion.div
            key={notice.id}
            role="alert"
            className="sp-notice"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: exitT }}
            transition={{ duration: 0.2, ease }}
            onMouseEnter={() => setNoticeHover(true)}
            onMouseLeave={() => setNoticeHover(false)}
          >
            <I icon={Alert02Icon} size={13} className="sp-notice-icon" />
            <span className="sp-notice-text">{notice.text}</span>
            <button type="button" className="sp-notice-close" aria-label="Dismiss" onClick={dismissNotice}>
              <I icon={Cancel01Icon} size={11} />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>{showInstall ? <InstallSheet key="install" onCopy={(t) => backend.copy(t)} onClose={closeInstall} /> : null}</AnimatePresence>

      <AnimatePresence>
        {menu && menuEntry ? (
          <div key="menu" className="sp-menu-anchor" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
            <Menu entry={menuEntry} up={menu.up} maxHeight={menu.maxHeight} onPick={pick} />
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
