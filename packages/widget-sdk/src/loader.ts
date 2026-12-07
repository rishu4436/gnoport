/** Source of the versioned browser loader. The host page does not supply amounts. */
export function loaderSource(appOrigin: string): string {
  const origin = appOrigin.replace(/\/$/, "");
  return `(() => {
  const ORIGIN = ${JSON.stringify(origin)};
  class GnoportWidget extends HTMLElement {
    connectedCallback() {
      const project = this.getAttribute("project-id") || "";
      const widget = this.getAttribute("widget-id") || "";
      const theme = this.getAttribute("theme") || "dark";
      const frame = document.createElement("iframe");
      const params = new URLSearchParams({ project, widget, theme, parent: location.origin });
      frame.src = ORIGIN + "/embed/widget?" + params.toString();
      frame.title = "VELPORT";
      frame.style.width = "100%";
      frame.style.minHeight = "420px";
      frame.style.border = "0";
      frame.setAttribute("referrerpolicy", "strict-origin");
      this.replaceChildren(frame);
      window.addEventListener("message", (event) => {
        if (event.origin !== ORIGIN || event.source !== frame.contentWindow) return;
        if (!event.data || event.data.channel !== "velport.widget.v1") return;
        if (event.data.type === "request-parent" && frame.contentWindow) {
          frame.contentWindow.postMessage({ channel: "velport.widget.v1", type: "parent", payload: { origin: location.origin } }, ORIGIN);
          return;
        }
        this.dispatchEvent(new CustomEvent("velport", { detail: event.data }));
      });
    }
  }
  if (!customElements.get("velport-widget")) customElements.define("velport-widget", GnoportWidget);
  if (!customElements.get("gnoport-widget")) customElements.define("gnoport-widget", class extends GnoportWidget {});
})();
`;
}
