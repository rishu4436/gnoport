/** The embed host controls placement only. Quotes always use the saved token and pool. */
export function loaderSource(appOrigin: string): string {
  const origin = new URL(appOrigin).origin;
  return `(() => {
  const origin = ${JSON.stringify(origin)};
  const channel = "velport.widget.v1";
  const script = document.currentScript;
  class VelportWidget extends HTMLElement {
    connectedCallback() {
      const widgetId = this.getAttribute("widget-id");
      if (!widgetId || this.frame) return;
      const floating = this.getAttribute("mode") === "floating";
      const root = this.shadowRoot || this.attachShadow({mode: "open"});
      const frame = this.frame = document.createElement("iframe");
      const params = new URLSearchParams({widget:widgetId});
      if (this.getAttribute("project-id")) params.set("project", this.getAttribute("project-id"));
      frame.src = origin + "/embed/widget?" + params;
      frame.title = "Buy tokens with VELPORT";
      frame.referrerPolicy = "strict-origin";
      frame.style.cssText = "border:0;width:100%;height:430px;display:block;color-scheme:dark;border-radius:20px";
      const panel = this.panel = document.createElement("div");
      panel.append(frame);
      root.replaceChildren(panel);
      this.style.display = "block";
      if (floating) {
        this.style.cssText += ";position:fixed;right:16px;bottom:16px;z-index:10000;";
        panel.style.cssText = "width:min(398px,calc(100vw - 32px));margin-bottom:10px;box-shadow:0 18px 65px #09081255;border-radius:20px";
        frame.style.maxHeight = "calc(100dvh - 108px)";
        panel.hidden = true;
        const toggle = this.toggleButton = document.createElement("button");
        toggle.type = "button";
        toggle.textContent = "Buy token ↗";
        toggle.setAttribute("aria-expanded", "false");
        toggle.style.cssText = "display:block;margin-left:auto;color:#161129;background:#c9b6ff;box-shadow:0 4px 18px #0c052538;border:none;border-radius:50px;font:600 15px/1.2 system-ui;padding:14px 22px;cursor:pointer";
        toggle.onclick = () => panel.hidden ? this.open() : this.close();
        root.append(toggle);
      }
      this.receive = (event) => {
        const data = event.data;
        if (event.origin !== origin || event.source !== frame.contentWindow || data?.channel !== channel) return;
        if (data.type === "request-parent") {
          frame.contentWindow.postMessage({channel, type:"parent", payload:{origin:location.origin}}, origin);
          return;
        }
        if (data.widgetId !== widgetId) return;
        if (data.type === "resize") {
          if (Number.isFinite(data.payload?.height)) frame.style.height = Math.min(1200, Math.max(160, data.payload.height)) + "px";
          return;
        }
        this.emit(data.type, data.payload);
      };
      window.addEventListener("message", this.receive);
    }
    emit(type, payload = {}) {
      this.dispatchEvent(new CustomEvent("velport", {bubbles:true, detail:{channel,widgetId:this.getAttribute("widget-id"),type,payload}}));
    }
    open() {
      this.panel.hidden = false;
      if (this.toggleButton) { this.toggleButton.textContent = "Close ×"; this.toggleButton.setAttribute("aria-expanded","true"); }
      this.emit("open");
    }
    close() {
      this.panel.hidden = true;
      if (this.toggleButton) { this.toggleButton.textContent = "Buy token ↗"; this.toggleButton.setAttribute("aria-expanded","false"); }
      this.emit("close");
    }
    refresh() { this.frame.src = this.frame.src; }
    destroy() { this.remove(); }
    disconnectedCallback() {
      window.removeEventListener("message", this.receive);
      this.frame = this.toggleButton = this.panel = null;
    }
  }
  if (!customElements.get("velport-widget")) customElements.define("velport-widget", VelportWidget);
  if (!customElements.get("gnoport-widget")) customElements.define("gnoport-widget", class extends VelportWidget {});
  const id = script?.dataset.widgetId;
  if (!id) return;
  const mount = () => {
    const widget = document.createElement("velport-widget");
    widget.setAttribute("widget-id",id);
    if (script.dataset.mode === "floating") widget.setAttribute("mode","floating");
    if (script.dataset.mode === "floating" || !document.body.contains(script)) document.body.append(widget);
    else script.after(widget);
  };
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded",mount,{once:true});
})();`;
}
