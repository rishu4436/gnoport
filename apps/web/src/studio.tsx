"use client";

import { ONYX_ASSETS } from "@velport/config";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Code2,
  Eye,
  ImagePlus,
  Maximize2,
  Monitor,
  Paintbrush,
  RotateCcw,
  Smartphone,
  X,
} from "lucide-react";
import { post } from "./client";
import { message, useData } from "./panels";
import { PurchaseForm, TOKENS, tokenName, type WidgetView } from "./purchase";
import { PublishKit } from "./campaign-report";
import { CopyValue, ModePicker, SavedWidget, snippet, useOrigin, type Mode } from "./widget-kit";
import { brandStyle, Coin } from "./branding";
import type { ProjectView } from "./public-project";

type Design = Pick<WidgetView, "primaryColor" | "logo" | "banner" | "launcher" | "placement" | "showBridge">;
const palette = ["#bda8ff", "#85edc3", "#94ceff", "#ffb999", "#ff9ec7", "#edfa87"];
const defaults: Design = { primaryColor: palette[0], launcher: "pill", placement: "right", showBridge: false, logo: "", banner: "" };
const draftKey = "velport.design.v1";

async function convertImage(file: File, logo: boolean) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw new Error("Use a PNG, JPEG or WebP file under 8 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = logo ? 160 : 960;
  canvas.height = logo ? 160 : 320;
  const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
  const w = bitmap.width * scale,
    h = bitmap.height * scale;
  canvas.getContext("2d")!.drawImage(bitmap, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  bitmap.close();
  for (const quality of [0.89, 0.7, 0.5]) {
    const url = canvas.toDataURL("image/webp", quality);
    if (url.startsWith("data:image/webp;") && url.length < (logo ? 60000 : 240000)) return url;
  }
  throw new Error("Try a simpler image or a browser with WebP support.");
}

function Upload({ kind, value, change }: { kind: "logo" | "banner"; value?: string; change: (src: string) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="upload-wrap">
      <label className={"upload " + kind}>
        {value ? <img alt="" src={value} /> : <ImagePlus size={18} />}
        {busy ? "Resizing…" : kind === "logo" ? "Token logo" : "Banner"}
        <input
          type="file"
          accept="image/png,image/webp,image/jpeg"
          disabled={busy}
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            setBusy(true);
            setError("");
            try {
              change(await convertImage(file, kind === "logo"));
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {value && (
        <button type="button" className="remove" aria-label={"Remove " + kind} onClick={() => change("")}>
          <X size={13} />
        </button>
      )}
      {error && <span className="warning">{error}</span>}
    </div>
  );
}

export function Studio({
  project,
  widgets,
  refresh,
  links = false,
  compact = false,
  signedIn = false,
}: {
  project?: ProjectView;
  widgets?: WidgetView[];
  refresh?: () => void;
  links?: boolean;
  compact?: boolean;
  signedIn?: boolean;
}) {
  const sample = useData<{ widget: WidgetView | null }>(project ? null : "/v1/projects/vpts-onyx");
  const [mode, setMode] = useState<Mode>(links ? "link" : "inline");
  const [design, setDesign] = useState(defaults);
  const [editing, setEditing] = useState<WidgetView>();
  const [token, setToken] = useState<string>(TOKENS.VPTS);
  const [custom, setCustom] = useState("");
  const [input, setInput] = useState<string>(TOKENS.wugnot);
  const [wrap, setWrap] = useState(true);
  const [fee, setFee] = useState(3000);
  const [slippage, setSlippage] = useState(50);
  const [testing, setTesting] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (testing) modal.current?.showModal();
  }, [testing]);
  const [phone, setPhone] = useState(false);
  const [open, setOpen] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [saved, setSaved] = useState<WidgetView>();
  const [ready, setReady] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const site = useOrigin();
  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
      if (draft) {
        setDesign(draft.design);
        if (!links) setMode(draft.mode);
        if (ONYX_ASSETS.some(asset => asset.swap && asset.key === draft.token) || draft.token === "custom") setToken(draft.token);
        if (draft.custom) setCustom(draft.custom);
        if (draft.input) setInput(draft.input);
        if (typeof draft.fee === "number") setFee(draft.fee);
        setWrap(draft.wrap ?? true);
        setSlippage(draft.slippage ?? 50);
      }
    } catch {
      /* optional session draft */
    }
    setReady(true);
  }, [links]);
  useEffect(() => {
    if (ready && !editing) {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify({ design, mode, token, custom, input, fee, wrap, slippage }));
      } catch {
        /* storage disabled */
      }
    }
  }, [ready, design, mode, editing, token, custom, input, fee, wrap, slippage]);
  function style(change: Design) {
    setDesign((d) => ({ ...d, ...change }));
    setSaved(undefined);
  }
  function changeMode(next: Mode) {
    setMode(next);
    setOpen(false);
    setShowCode(false);
  }
  function edit(item?: WidgetView) {
    setOpen(false);
    setEditing(item);
    setSaved(undefined);
    setResult("");
    setShowCode(false);
    setDesign(
      item
        ? {
            primaryColor: item.primaryColor,
            logo: item.logo || "",
            banner: item.banner || "",
            launcher: item.launcher || "pill",
            placement: item.placement || "right",
            showBridge: item.showBridge === true,
          }
        : defaults,
    );
    if (item) top.current?.scrollIntoView({ block: "start" });
  }
  const output = editing?.outputToken ?? (token === "custom" ? custom : token);
  const symbol = tokenName(output);
  const demo = sample?.data?.widget;
  const active =
    (editing && (widgets?.find((w) => w.id === editing.id) ?? editing)) ??
    (!project &&
    output === TOKENS.VPTS &&
    demo?.outputToken === output &&
    demo.wrapNative &&
    input === demo.inputToken &&
    wrap &&
    fee === demo.fee &&
    slippage === demo.slippageBps
      ? demo
      : undefined);
  const preview: WidgetView = {
    ...(active ?? {
      id: "",
      name: "Preview",
      projectId: "",
      inputToken: input,
      outputToken: output,
      wrapNative: wrap && input === TOKENS.wugnot,
      fee: fee || 3000,
      autoRoute: fee === 0,
      slippageBps: slippage,
      origins: [],
    }),
    ...design,
  };
  const hosted = active ? "/buy/" + (project?.slug ?? "vpts-onyx") + "?widget=" + encodeURIComponent(active.id) : "";
  const codeId = project && active ? active.id : "YOUR_WIDGET_ID";
  async function save(form: HTMLFormElement) {
    if (!project) return;
    setBusy(true);
    setResult("");
    const fields = new FormData(form);
    try {
      const { widget } = editing
        ? await post<{ widget: WidgetView }>("/v1/widgets/" + editing.id + "/settings", design)
        : await post<{ widget: WidgetView }>("/v1/widgets", {
            projectId: project.id,
            name: fields.get("name"),
            inputToken: input,
            outputToken: output,
            wrapNative: input === TOKENS.wugnot && wrap,
            fee: fee || 3000,
            autoRoute: fee === 0,
            slippageBps: Number(fields.get("slippageBps")),
            origins: String(fields.get("origins") ?? "")
              .split(/\s+/)
              .filter(Boolean),
            ...design,
          });
      setSaved(widget);
      setEditing(widget);
      setShowCode(true);
      refresh?.();
      top.current?.scrollIntoView({ block: "start" });
    } catch (e) {
      setResult(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className={"lab" + (compact ? " home-lab" : "")} ref={top} style={brandStyle(design)}>
        <form
          className="customizer"
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          <div className="spread">
            <h3>
              <Paintbrush size={17} /> {editing ? "Edit design" : "Customize"}
            </h3>
            <button
              className="icon-button"
              type="button"
              title="Reset design"
              aria-label="Reset design"
              onClick={() => style(defaults)}
            >
              <RotateCcw size={16} />
            </button>
          </div>
          <div className="field-group">
            <span>Placement</span>
            <ModePicker mode={mode} change={changeMode} />
          </div>
          {editing ? (
            <div className="spread">
              <strong>
                {symbol} · {editing.name}
              </strong>
              <button className="text-link" type="button" onClick={() => edit()}>
                New widget
              </button>
            </div>
          ) : (
            <label>
              Receive token
              <select
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  setOpen(false);
                }}
              >
                {ONYX_ASSETS.filter(asset => asset.swap && asset.key !== TOKENS.wugnot).map(asset =>
                  <option key={asset.key} value={asset.key}>{asset.symbol} · {asset.name}</option>
                )}
                <option value="custom">Custom GRC20 token</option>
              </select>
            </label>
          )}
          {!editing && token === "custom" && (
            <label>
              Token key
              <input
                required
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="gno.land/r/name/token.SYMBOL"
              />
            </label>
          )}
          <div className="field-group">
            <span>Accent color</span>
            <div className="swatches">
              {palette.map((color) => (
                <button
                  key={color}
                  aria-label={"Use " + color}
                  type="button"
                  aria-pressed={color === design.primaryColor}
                  style={{ background: color }}
                  onClick={() => style({ primaryColor: color })}
                >
                  {color === design.primaryColor && <Check size={16} />}
                </button>
              ))}
              <label title="Custom color" className="custom-color">
                +
                <input
                  aria-label="Custom accent"
                  type="color"
                  value={design.primaryColor}
                  onChange={(e) => style({ primaryColor: e.target.value })}
                />
              </label>
            </div>
          </div>
          <label className="check">
            <input type="checkbox" checked={design.showBridge === true}
              onChange={(e) => style({ showBridge: e.target.checked })} />
            Show mainnet bridge estimates
          </label>
          <div className="field-group">
            <span>Brand images</span>
            <div className="uploads">
              <Upload kind="logo" value={design.logo} change={(logo) => style({ logo })} />
              <Upload kind="banner" value={design.banner} change={(banner) => style({ banner })} />
            </div>
          </div>
          {mode === "floating" && (
            <div className="grid-2">
              <label>
                Button style
                <select
                  value={design.launcher}
                  onChange={(e) => style({ launcher: e.target.value as Design["launcher"] })}
                >
                  <option value="pill">Solid</option>
                  <option value="outline">Outline</option>
                  <option value="icon">Icon only</option>
                </select>
              </label>
              <label>
                Position
                <select
                  value={design.placement}
                  onChange={(e) => style({ placement: e.target.value as Design["placement"] })}
                >
                  <option value="right">Bottom right</option>
                  <option value="left">Bottom left</option>
                </select>
              </label>
            </div>
          )}
          {project && !editing && (
            <label>
              Campaign / widget name
              <input name="name" required maxLength={80} defaultValue="Purchase widget" />
            </label>
          )}
          {!editing && (!compact || token === "custom") && (
            <details className="route">
              <summary>Pool &amp; slippage</summary>
              <div className="stack">
                <label>
                  Input token key
                  <input required value={input} onChange={(e) => setInput(e.target.value)} />
                </label>
                {input === TOKENS.wugnot && (
                  <label className="check">
                    <input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.target.checked)} /> Wrap native
                    GNOT
                  </label>
                )}
                <div className="grid-2">
                  <label>
                    Pool routing
                    <select name="fee" value={fee} onChange={(e) => setFee(Number(e.target.value))}>
                      <option value={0}>Auto · best output</option>
                      {[100, 500, 3000, 10000].map((f) => (
                        <option key={f} value={f}>
                          {f / 10000}%
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Slippage in bps
                    <input
                      name="slippageBps"
                      type="number"
                      required
                      min="0"
                      max="1000"
                      value={slippage}
                      onChange={(e) => setSlippage(Number(e.target.value))}
                    />
                  </label>
                </div>
              </div>
            </details>
          )}
          {project && !editing && (
            <>
              <label>
                Allowed websites
                <textarea name="origins" rows={2} placeholder="https://your-project.com" />
              </label>
              <small>One HTTPS origin per line. Leave blank for hosted links only.</small>
            </>
          )}
          {project ? (
            <button className="btn full" disabled={busy}>
              {busy ? "Saving…" : editing ? "Save design" : "Save widget"}
            </button>
          ) : (
            <Link
              className="btn full"
              href={compact ? "/build/widgets" : signedIn ? "/build/create" : "/connect?next=/build/widgets"}
            >
              {compact ? "Continue in studio" : signedIn ? "Register project" : "Connect Adena to publish"}{" "}
              <ArrowUpRight size={17} />
            </Link>
          )}
          {result && (
            <p className="warning" role="alert">
              {result}
            </p>
          )}
          {!compact && !project && (
            <small>Your draft stays in this tab. Publish with a registered project and a GnoSwap pool.</small>
          )}
        </form>
        <div className="canvas">
          <div className="canvas-bar">
            <div className="spread">
              <button type="button" aria-pressed={!showCode} onClick={() => setShowCode(false)}>
                <Eye /> Preview
              </button>
              <button type="button" aria-pressed={showCode} onClick={() => setShowCode(true)}>
                <Code2 /> {mode === "link" ? "Link" : "Code"}
              </button>
            </div>
            <div className="spread">
              <button aria-label="Test widget" title="Test widget" onClick={() => setTesting(true)}>
                <Maximize2 />
                <span className="test-label">Test</span>
              </button>
              <button
                aria-label="Desktop preview"
                title="Desktop"
                aria-pressed={!phone}
                onClick={() => setPhone(false)}
              >
                <Monitor />
              </button>
              <button aria-label="Mobile preview" title="Mobile" aria-pressed={phone} onClick={() => setPhone(true)}>
                <Smartphone />
              </button>
            </div>
          </div>
          {testing && (
            <dialog className="test-modal" ref={modal} aria-label="Test widget" onClose={() => setTesting(false)}>
              <div className="spread">
                <h3>Test widget</h3>
                <button className="icon-button" aria-label="Close test" onClick={() => modal.current?.close()}>
                  <X size={19} />
                </button>
              </div>
              <p className="muted">
                {active
                  ? "Live Onyx checkout. Signing in Adena spends testnet tokens."
                  : "Quote preview only. Save this widget to enable purchases."}
              </p>
              <PurchaseForm widget={preview} draft={!active} hosted={hosted || undefined} />
            </dialog>
          )}
          {showCode ? (
            <div className="install stack">
              <h3>{saved ? "Widget saved" : mode === "link" ? "Share checkout" : "Install the widget"}</h3>
              {mode === "link" ? (
                hosted ? (
                  <CopyValue value={site + hosted} label={project ? "Copy buy link" : "Copy sample link"} />
                ) : (
                  <p>Save the widget to get a hosted link.</p>
                )
              ) : (
                <CopyValue
                  value={snippet(site, mode, codeId)}
                  label={project && active ? "Copy embed code" : "Copy template"}
                />
              )}
              {project && active && <PublishKit key={active.id} widget={active} hosted={hosted} mode={mode} />}
              {!project && <p>Sample only. Publish a widget to get your own ID and share your design.</p>}
              {project && !active && <p>Save your widget to generate the code with its ID.</p>}
              {project && active && !active.origins.length && (
                <p className="warning">Add an allowed website below to enable the embed.</p>
              )}
              {hosted && (
                <Link className="text-link" target="_blank" href={hosted}>
                  Open {project ? "hosted checkout" : "sample checkout"} ↗
                </Link>
              )}
              {project && (
                <Link href="/build/links" className="text-link">
                  Create a tracked magic link →
                </Link>
              )}
              <Link className="text-link" href="/docs">
                Integration guide →
              </Link>
            </div>
          ) : (
            <div className={"stage " + mode + (phone ? " phone" : "")} data-side={design.placement}>
              {mode === "floating" && !open && (
                <div className="float-host">
                  <div className="mock-nav">
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className="float-brand">
                    <Coin symbol={symbol} src={design.logo} size={44} />
                    <strong>{project?.name || symbol}</strong>
                  </div>
                  <span />
                  <span />
                  <span />
                  <p>Click the button to test your checkout.</p>
                </div>
              )}
              {mode === "link" && !open && (
                <section className="magic-preview">
                  <div className="magic-wall">{design.banner && <img src={design.banner} alt="" />}</div>
                  <Coin symbol={symbol} src={design.logo} size={62} />
                  <h2>{project?.name || symbol}</h2>
                  <p>Buy {symbol} on Gno.land · Onyx testnet</p>
                  <button className="btn full" onClick={() => setOpen(true)}>
                    Buy {symbol} <ArrowUpRight size={17} />
                  </button>
                </section>
              )}
              {(open || mode === "inline") && (
                <div className="preview-slot">
                  {mode === "link" && (
                    <button className="text-link" onClick={() => setOpen(false)}>
                      ← Magic link
                    </button>
                  )}
                  {sample?.error && !project && <p className="warning">{sample.error}</p>}
                  <PurchaseForm
                    widget={preview}
                    key={[preview.id, preview.paused, input, output, wrap, fee, slippage].join("|")}
                    draft={!active}
                    hosted={hosted || undefined}
                  />
                </div>
              )}
              {mode === "floating" && (
                <button
                  className={"launcher " + design.launcher}
                  aria-label={open ? "Close widget" : "Buy token ↗"}
                  aria-expanded={open}
                  onClick={() => setOpen(!open)}
                >
                  {open ? (
                    <X size={18} />
                  ) : design.logo ? (
                    <Coin src={design.logo} symbol={symbol} />
                  ) : design.launcher === "icon" ? (
                    <ArrowUpRight />
                  ) : null}
                  {design.launcher !== "icon" && (open ? "Close" : "Buy token ↗")}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {widgets?.length && project && refresh ? (
        <>
          <h2>Saved widgets</h2>
          {widgets.map((item) => (
            <SavedWidget key={item.id} widget={item} slug={project.slug} refresh={refresh} edit={() => edit(item)} />
          ))}
        </>
      ) : null}
    </>
  );
}
