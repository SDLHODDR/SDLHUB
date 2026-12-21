import { sanitizeHtml } from "../../../../shared/utils/safeHtml";
import { stripHtmlToText } from "../../../../shared/utils/formatUtils";

/*
 * Broadcast message text: editor HTML (cleaned again for display), or plain text from
 * before the editor (escaped, line breaks kept).
 */
const looksLikeHtml = (text) => /<\/?[a-z][^>]*>/i.test(text || "");

const escapeHtml = (text) =>
  String(text || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* Safe HTML for dangerouslySetInnerHTML, and the editor's starting value */
export const broadcastHtml = (text) =>
  looksLikeHtml(text) ? sanitizeHtml(text) : escapeHtml(text).replace(/\r?\n/g, "<br>");

/* Plain text: list preview, search, "is it empty?" */
export const broadcastText = (text) =>
  (looksLikeHtml(text) ? stripHtmlToText(String(text).replace(/<(br|\/p|\/div|\/li)\b[^>]*>/gi, "$&\n")) : String(text || ""))
    .replace(/\u00a0/g, " ")
    .trim();
