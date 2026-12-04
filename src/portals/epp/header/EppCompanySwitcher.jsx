import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  EPP_CONTEXT_CHANGED,
  getEppContext,
  setEppContext,
} from "../services/eppContextService";
import {
  notifyError,
  notifySuccess,
} from "../../../shared/services/alertService";
import { useOutsideClose } from "./useOutsideClose";
import { useEppOtherTabs } from "./useEppOtherTabs";

/*
 * Header house icon: the companies (sites) the user works in; picking one switches EPP to
 * it for the same year and opens its dashboard. As in the old EPP, shown only to users
 * allowed to change company (BCS_USERS.INI_PATH = 'Y').
 */
const EppCompanySwitcher = () => {
  const navigate = useNavigate();
  const [info, setInfo] = useState(null); // {sites, context, canChangeSite}
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(null);
  const ref = useRef(null);
  // The site is shared by every EPP tab (server session): switch only when EPP is open here alone.
  const otherTabs = useEppOtherTabs();
  const locked = otherTabs > 0;
  const close = useCallback(() => setOpen(false), []);
  useOutsideClose(open, ref, close);

  const load = useCallback(() => {
    getEppContext()
      .then((res) => res?.status && setInfo(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(EPP_CONTEXT_CHANGED, load);
    return () => window.removeEventListener(EPP_CONTEXT_CHANGED, load);
  }, [load]);

  if (!info?.canChangeSite || !info?.context || !(info.sites || []).length)
    return null;

  const current = info.context.site;

  const switchTo = async (site) => {
    if (site === current) return close();
    if (locked) return;
    setSwitching(site);
    try {
      const res = await setEppContext({ year: info.context.year, site });
      if (!res?.status)
        throw new Error(res?.message || "Unable to switch site.");
      notifySuccess(`Switched to ${site}`);
      close();
      navigate("/epp/dashboard");
    } catch (error) {
      notifyError(error?.message || "Unable to switch site.");
    } finally {
      setSwitching(null);
    }
  };

  return (
    <div className="epp-hdr" ref={ref}>
      <button
        type="button"
        className={`epp-hdr-btn${open ? " open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        title={`Site: ${current} (click to switch)`}
        aria-expanded={open}
      >
        <i className="ti ti-home" />
        <span className="epp-hdr-site">{current}</span>
      </button>

      {open && (
        <div className={`epp-hdr-pop epp-site-pop${locked ? " is-locked" : ""}`} role="menu">
          <div className="epp-hdr-pop-head">
            <i className="ti ti-building" />
            Switch site
          </div>
          {locked && (
            <div className="epp-site-locked" role="note">
              <i className="ti ti-lock" />
              <span>
                EPP is open in {otherTabs === 1 ? "another tab" : `${otherTabs} other tabs`}. Close{" "}
                {otherTabs === 1 ? "it" : "them"} to switch site.
              </span>
            </div>
          )}
          <ul className="epp-site-list">
            {info.sites.map((site) => (
              <li key={site.value}>
                <button
                  type="button"
                  className={site.value === current ? "current" : ""}
                  onClick={() => switchTo(site.value)}
                  disabled={Boolean(switching) || (locked && site.value !== current)}
                >
                  <i
                    className={
                      site.value === current
                        ? "ti ti-circle-check-filled"
                        : "ti ti-circle-arrow-right"
                    }
                  />
                  <span className="epp-site-code">{site.value}</span>
                  {switching === site.value && (
                    <span className="spinner-border spinner-border-sm ms-auto" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default EppCompanySwitcher;
