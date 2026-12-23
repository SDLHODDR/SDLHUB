import { useEffect, useRef, useState } from "react";
import EppModal from "../../../components/common/EppModal";
import EppTabs from "../../../components/common/EppTabs";
import { fetchBalConfDoc } from "../../../services/eppAcctSetupService";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmy = (iso) => {
  const [y, m, d] = String(iso || "").split("-");
  return y && m && d ? `${d}-${MON[Number(m) - 1]}-${y}` : "";
};

/** The two PDFs a party's mail encloses, with their tab names and periods. */
const partyDocs = (filter, yearStart) => {
  const customer = filter.type === "C";
  const ledger = { C: "Customer Ledger", S: "Supplier Ledger", T: "Transporter Ledger" }[filter.type] || "Ledger";
  return [
    { doc: "ageing", label: customer ? "Receivable Ageing" : "Payable Ageing", period: dmy(filter.date) },
    { doc: "ledger", label: ledger, period: `${dmy(yearStart)} - ${dmy(filter.date)}` },
  ];
};

/*
 * A party's ageing and ledger side by side as tabs (as the old EPP report window), so they can
 * be compared: both are fetched at once and stay loaded while switching. A tab can be closed;
 * closing the last one closes the viewer.
 */
const BalConfDocs = ({ filter, yearStart, row, first, onClose }) => {
  const [tabs, setTabs] = useState(() => partyDocs(filter, yearStart).map((t) => ({ ...t, url: "", error: "" })));
  const [active, setActive] = useState(first);
  const urls = useRef([]);

  useEffect(() => {
    let alive = true;
    partyDocs(filter, yearStart).forEach(({ doc }) => {
      fetchBalConfDoc(filter, row.code, doc)
        .then((url) => {
          if (!alive) return URL.revokeObjectURL(url);
          urls.current.push(url);
          setTabs((p) => p.map((t) => (t.doc === doc ? { ...t, url } : t)));
        })
        .catch((error) => {
          if (alive && !error?.cancelled) {
            setTabs((p) => p.map((t) => (t.doc === doc ? { ...t, error: error?.message || "Unable to make the report." } : t)));
          }
        });
    });
    return () => {
      alive = false;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
    };
  }, [filter, yearStart, row.code]);

  const closeTab = (doc) => {
    const left = tabs.filter((t) => t.doc !== doc);
    if (!left.length) return onClose();
    setTabs(left);
    if (active === doc) setActive(left[0].doc);
  };

  return (
    <EppModal title={row.name} subtitle={row.code} size="xl" dialogClassName="epp-bcm-docs-dialog" onClose={onClose}>
      <EppTabs
        tabs={tabs.map((t) => ({
          key: t.doc,
          label: (
            <span className="epp-bcm-doctab">
              <span>
                {t.label}
                <small>{t.period}</small>
              </span>
              <span
                role="button"
                tabIndex={0}
                className="epp-bcm-doctab-x"
                aria-label={`Close ${t.label}`}
                title="Close"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(t.doc);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    closeTab(t.doc);
                  }
                }}
              >
                <i className="ti ti-x" />
              </span>
            </span>
          ),
        }))}
        active={active}
        onChange={setActive}
      >
        {tabs.map((t) => (
          <div key={t.doc} hidden={t.doc !== active} className="epp-bcm-docpane">
            {t.error ? (
              <p className="text-danger mb-0">{t.error}</p>
            ) : !t.url ? (
              <div className="text-center py-5">
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                Making the {t.label.toLowerCase()}...
              </div>
            ) : (
              <>
                <iframe title={`${t.label} ${row.code}`} src={`${t.url}#navpanes=0&view=FitH`} className="epp-bcm-docframe" />
                <a href={t.url} target="_blank" rel="noreferrer" className="fs-13">
                  <i className="ti ti-external-link me-1" />
                  Open in a new tab
                </a>
              </>
            )}
          </div>
        ))}
      </EppTabs>
    </EppModal>
  );
};

export default BalConfDocs;
