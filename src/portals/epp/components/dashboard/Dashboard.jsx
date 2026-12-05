import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EPP_CONTEXT_CHANGED, getEppContext } from "../../services/eppContextService";
import { getEppDashboard } from "../../services/eppDashboardService";
import EppEntryModal from "../EppEntryModal";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { notifyError } from "../../../../shared/services/alertService";
import {
  KpiTile,
  GrnStatusCard,
  BucketCard,
  PendingLeaveCard,
  GatepassDueCard,
  DonutCard,
} from "./EppDashboardWidgets";
import { dayBucketLabel } from "./eppDashboardFormat";
import "../../assets/css/eppDashboard.css";

const AGEING_TONES = { OPEN_GRN: "danger", OPEN_PO: "primary", SO_NON_COMP: "warning" };

/*
 * EPP dashboard for the year and company chosen on entering EPP (same tiles as the old
 * EPP dashboard; which ones a user sees comes from their EPP profile). Opening EPP
 * without a choice (a bookmark, a new tab) asks for it first.
 */
const EppDashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [context, setContext] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [showEntry, setShowEntry] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getEppDashboard();
      if (!res?.status) throw new Error(res?.message || "Unable to load the EPP dashboard.");
      setDashboard(res.data);
      setContext(res.data?.context || null);
    } catch (error) {
      if (!error?.cancelled) {
        // 409: no year / company chosen yet in this login session.
        if (error?.status === 409) setShowEntry(true);
        else notifyError(error?.message || "Unable to load the EPP dashboard.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getEppContext()
      .then((res) => {
        if (!active) return;
        const current = res?.status ? res.data?.context : null;
        if (current) {
          setContext(current);
          loadDashboard();
        } else {
          setShowEntry(true);
          setLoading(false);
        }
      })
      .catch((error) => {
        if (active && !error?.cancelled) {
          notifyError(error?.message || "Unable to load the EPP year and company.");
          setShowEntry(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  // Company / year switched from the header: show the new company's figures.
  useEffect(() => {
    const reload = () => loadDashboard();
    window.addEventListener(EPP_CONTEXT_CHANGED, reload);
    return () => window.removeEventListener(EPP_CONTEXT_CHANGED, reload);
  }, [loadDashboard]);

  const entryModal = showEntry && (
    <EppEntryModal
      onSuccess={(next) => {
        setContext(next);
        setShowEntry(false);
        loadDashboard();
      }}
      // Without a year and company there is nothing to show: go back to ePortal.
      onClose={() => (context ? setShowEntry(false) : navigate("/eportal/dashboard"))}
    />
  );

  if (loading) return <SDLPageLoader />;

  const tiles = dashboard?.tiles || [];
  const ageing = dashboard?.ageing || [];
  const donuts = dashboard?.donuts || [];
  const hasCards =
    ageing.length || donuts.length || dashboard?.woYield || dashboard?.pendingLeave || dashboard?.gatepassDue;
  const isEmpty = dashboard && !tiles.length && !hasCards && !dashboard?.grnStatus;

  return (
    <div className="epd">
      <div className="page-header">
        <div className="page-title">
          <h4>EPP Dashboard</h4>
        </div>
      </div>

      {tiles.length > 0 && (
        <div className="epd-tiles">
          {tiles.map((tile) => (
            <KpiTile key={tile.key} tile={tile} />
          ))}
        </div>
      )}

      {dashboard?.grnStatus && <GrnStatusCard data={dashboard.grnStatus} />}

      {hasCards ? (
        <div className="epd-masonry">
          {ageing.map((item) => (
            <BucketCard key={item.key} data={item} tone={AGEING_TONES[item.key]} unitLabel={dayBucketLabel} />
          ))}
          {dashboard.woYield && <BucketCard data={dashboard.woYield} tone="success" />}
          {dashboard.pendingLeave && <PendingLeaveCard data={dashboard.pendingLeave} />}
          {dashboard.gatepassDue && <GatepassDueCard data={dashboard.gatepassDue} />}
          {donuts.map((item) => (
            <DonutCard key={item.key} data={item} />
          ))}
        </div>
      ) : null}

      {isEmpty && (
        <div className="card">
          <div className="epd-empty">
            <i className="ti ti-layout-dashboard" />
            Nothing to show for {context?.siteLabel || "this company"} right now.
          </div>
        </div>
      )}

      {entryModal}
    </div>
  );
};

export default EppDashboard;
