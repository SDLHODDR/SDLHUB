/* Device and browser of a login (Reports > User Login Report). */

const DEVICE_ICON = { Desktop: "ti-device-desktop", Mobile: "ti-device-mobile", Tablet: "ti-device-ipad" };

/* "Desktop" with its icon, and "Windows 10/11 · Chrome 131" under it. */
export const DeviceCell = ({ device, os, browser }) =>
  device ? (
    <div className="lr-device">
      <span className="lr-device-type">
        <i className={`ti ${DEVICE_ICON[device] || "ti-devices"}`} aria-hidden="true" /> {device}
      </span>
      <span className="lr-device-meta">{[os, browser].filter(Boolean).join(" · ")}</span>
    </div>
  ) : (
    <span className="text-muted">-</span>
  );

/* "Mobile · Android 14 · Chrome 131" as given for entries and last logins. */
export const DeviceText = ({ text }) => {
  const [device = "", os = "", browser = ""] = (text || "").split(" · ");
  return <DeviceCell device={device} os={os} browser={browser} />;
};
