/* How a notification's text is shown: the bell panel's popup and the Notification History page. */
import { createElement } from "react";
import { formatDate } from "../utils/commonUtils";
import { describeRequestDecision, parseOutdoorDutyCancel } from "../utils/notificationText";

const DESCRIPTION_TAGS = new Set([
  "b", "strong", "i", "em", "u", "s", "del", "ins", "mark",
  "p", "div", "br", "ul", "ol", "li", "blockquote",
]);
const IGNORED_DESCRIPTION_TAGS = new Set([
  "script", "style", "iframe", "object", "svg", "math", "template",
]);

const renderDescriptionNode = (node, key) => {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1) return null;

  const tagName = node.tagName.toLowerCase();
  if (IGNORED_DESCRIPTION_TAGS.has(tagName)) return null;

  const children = Array.from(node.childNodes).map((child, index) =>
    renderDescriptionNode(child, index),
  );
  if (!DESCRIPTION_TAGS.has(tagName)) return children;

  return createElement(tagName, { key }, ...children);
};

export const renderDescription = (description) => {
  if (typeof description !== "string") return description;

  const document = new DOMParser().parseFromString(description, "text/html");
  return Array.from(document.body.childNodes).map((node, index) =>
    renderDescriptionNode(node, index),
  );
};

/* An approved or rejected request (leave, outdoor duty, ticket, conference room), with the approver's remarks. */
const DecisionMessage = ({ decision }) => (
  <div className="sdlhub-notification__od">
    <div className={`sdlhub-notification__od-title ${decision.approved ? "is-approved" : ""}`}>
      <i className={`ti ${decision.icon || (decision.approved ? "ti-calendar-check" : "ti-calendar-x")}`} aria-hidden="true" />
      {decision.title}
    </div>
    <dl className="sdlhub-notification__od-facts">
      {decision.facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
    {decision.remarks && (
      <div className={`sdlhub-notification__od-remarks ${decision.approved ? "" : "is-cancel"}`}>
        <span>{decision.remarksLabel || (decision.approved ? "Remarks" : "Reason for Rejection")}</span>
        <p>{decision.remarks}</p>
      </div>
    )}
    {decision.note && <p className="sdlhub-notification__od-note">{decision.note}</p>}
  </div>
);

/* Popup text: an outdoor duty cancellation, or a decision on a request, in labelled parts, anything else as it is. */
export const NotificationMessage = ({ item }) => {
  const description = item.DESCR ?? item.descr;
  const type = item.ATTN_TYPE ?? item.attn_type;
  const decision = describeRequestDecision(type, description);
  if (decision) return <DecisionMessage decision={decision} />;

  const cancel = type === "OD_CANCEL" ? parseOutdoorDutyCancel(description) : null;
  if (!cancel) return description;

  return (
    <div className="sdlhub-notification__od">
      <div className="sdlhub-notification__od-title">
        <i className="ti ti-calendar-x" aria-hidden="true" /> Outdoor Duty Cancelled
      </div>
      <dl className="sdlhub-notification__od-facts">
        <div>
          <dt>Employee</dt>
          <dd>{cancel.employee}</dd>
        </div>
        <div>
          <dt>Duty Date</dt>
          <dd>{formatDate(cancel.date)}</dd>
        </div>
        <div>
          <dt>Out Type</dt>
          <dd>{cancel.outType}</dd>
        </div>
      </dl>
      {cancel.cancelRemarks && (
        <div className="sdlhub-notification__od-remarks is-cancel">
          <span>Cancellation Remarks</span>
          <p>{cancel.cancelRemarks}</p>
        </div>
      )}
      {cancel.requestRemarks && (
        <div className="sdlhub-notification__od-remarks">
          <span>Original Request Remarks</span>
          <p>{cancel.requestRemarks}</p>
        </div>
      )}
      <p className="sdlhub-notification__od-note">
        This request was pending your authorization and has been withdrawn. No action is needed.
      </p>
    </div>
  );
};
