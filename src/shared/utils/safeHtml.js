/*
 * Cleans rich-text editor HTML (SDLtextEditor) for display with
 * dangerouslySetInnerHTML: keeps simple formatting tags, the formatting part of
 * inline styles (bold, italic, underline, colour, size, alignment), <font>
 * size/color/face and safe http(s)/mailto links; removes scripts, iframes,
 * event handlers, classes and url()/expression() styles.
 * Same rules as gpCleanHtml() in api/eportal/gatepass/gp_head.php (save side).
 */
const STYLE_PROPS = new Set([
  "font-weight", "font-style", "text-decoration", "text-decoration-line", "text-align",
  "color", "background-color", "font-size",
]);
const STYLE_VALUE = /^(#[0-9a-f]{3,8}|rgba?\([0-9.,\s%]+\)|[a-z0-9.\s%-]+)$/i;

const cleanStyle = (style) =>
  String(style || "")
    .split(";")
    .map((decl) => {
      const i = decl.indexOf(":");
      if (i < 0) return null;
      const prop = decl.slice(0, i).trim().toLowerCase();
      const val = decl.slice(i + 1).trim();
      return STYLE_PROPS.has(prop) && STYLE_VALUE.test(val) ? `${prop}: ${val}` : null;
    })
    .filter(Boolean)
    .join("; ");

const FONT_ATTRS = {
  size: /^[1-7]$/,
  color: /^(#[0-9a-f]{3,8}|[a-z]+)$/i,
  face: /^[a-z0-9 ,'"-]+$/i,
};
const ALLOWED_TAGS = new Set([
  "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "DEL",
  "P", "DIV", "SPAN", "BR", "UL", "OL", "LI",
  "H1", "H2", "H3", "PRE", "CODE", "BLOCKQUOTE", "A", "FONT", "SUB", "SUP",
]);
const DROP_WITH_CONTENT = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT"]);

const cleanNode = (node) => {
  [...node.childNodes].forEach((child) => {
    if (child.nodeType === Node.COMMENT_NODE) {
      child.remove();
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) return;

    if (DROP_WITH_CONTENT.has(child.tagName)) {
      child.remove();
      return;
    }
    cleanNode(child);

    if (!ALLOWED_TAGS.has(child.tagName)) {
      child.replaceWith(...child.childNodes); // keep the text, drop the tag
      return;
    }

    const href = child.tagName === "A" ? (child.getAttribute("href") || "").trim() : "";
    const style = cleanStyle(child.getAttribute("style"));
    const font = {};
    if (child.tagName === "FONT") {
      Object.entries(FONT_ATTRS).forEach(([name, re]) => {
        const v = (child.getAttribute(name) || "").trim();
        if (v && re.test(v)) font[name] = v;
      });
    }
    [...child.attributes].forEach((attr) => child.removeAttribute(attr.name));
    if (style) child.setAttribute("style", style);
    Object.entries(font).forEach(([name, v]) => child.setAttribute(name, v));
    if (href && /^(https?:|mailto:)/i.test(href)) {
      child.setAttribute("href", href);
      child.setAttribute("target", "_blank");
      child.setAttribute("rel", "noopener noreferrer");
    }
  });
};

export const sanitizeHtml = (html) => {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<div>${String(html)}</div>`, "text/html");
  const root = doc.body.firstChild;
  if (!root) return "";
  cleanNode(root);
  return root.innerHTML;
};
