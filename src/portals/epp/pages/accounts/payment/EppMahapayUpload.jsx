import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { getMahapay, makeMahapayFile } from "../../../services/eppPaymentService";
import { ok } from "../../outward/outwardUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherMeta } from "../voucher/VoucherHeader";
import { isoText, useEppContextVersion } from "../setup/setupUtils";
import { money } from "../opbal/opBalUtils";
import { STATUS_BADGE } from "./paymentUtils";
import "../accounts.css";

const TITLE = "Mahapay Upload";

/** The page for one EPP site (remounted when it is changed): a day's Maha Pay payments and the upload file. */
const MahapayBody = ({ entry }) => {
  const [page, setPage] = useState(null); // getMahapay's data | { failed }
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [ticked, setTicked] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  const load = async (day) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const data = ok(await getMahapay(day), "Unable to load the Maha Pay payments.");
      if (mine !== seq.current) return;
      setPage(data);
      setDate(data.date);
      setTicked([]);
      setErrors({});
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the Maha Pay payments." });
      setPage((prev) => prev || { failed: true });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(""); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the Maha Pay payments. Please reload the page.</div>
        </div>
      </>
    );
  }

  const payments = page.payments || [];
  const pickable = payments.filter((p) => p.canPick);
  const canEdit = page.access === "edit";
  const toggle = (id, on) => {
    setTicked((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)));
    setErrors((prev) => ({ ...prev, [`pay_${id}`]: "", ids: "" }));
  };
  const tickedNet = payments.filter((p) => ticked.includes(p.id)).reduce((s, p) => s + Number(p.net || 0), 0);
  // The table redraws its cells only when its rows change: the ticks and errors go in them.
  const rows = payments.map((p, i) => ({ ...p, no: i + 1, on: ticked.includes(p.id), error: errors[`pay_${p.id}`] || "" }));

  const make = async () => {
    if (busy) return;
    if (!ticked.length) {
      setErrors({ ids: "Please tick the payments to put in the file." });
      return;
    }
    const sure = await confirmAction(
      "Create the payment text file?",
      `${ticked.length} payment${ticked.length === 1 ? "" : "s"} (${money(tickedNet)}) go in the file for the bank.`,
      { note: "They are marked as put in a file and can't be ticked again." },
    );
    if (!sure) return;
    setBusy(true);
    try {
      await makeMahapayFile(date, ticked);
      notifySuccess("The file is made. Please upload it to the bank.");
      load(date);
    } catch (error) {
      const fe = error?.errors || {};
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to make the Maha Pay file." });
      if (error?.response?.status === 409) load(date);
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (r) => r.no },
    ...(canEdit
      ? [
          {
            header: (
              <input
                type="checkbox"
                className="form-check-input"
                aria-label="Tick all the payments that can go in the file"
                checked={pickable.length > 0 && pickable.every((p) => ticked.includes(p.id))}
                disabled={busy || !pickable.length}
                onChange={(event) => {
                  setTicked(event.target.checked ? pickable.map((p) => p.id) : []);
                  setErrors({});
                }}
              />
            ),
            style: { width: "44px" },
            body: (r) =>
              r.canPick ? (
                <input
                  id={`epp-mh-${r.id}`}
                  type="checkbox"
                  className={`form-check-input${r.error ? " is-invalid" : ""}`}
                  aria-label={`Put ${r.id} in the file`}
                  checked={r.on}
                  disabled={busy}
                  onChange={(event) => toggle(r.id, event.target.checked)}
                />
              ) : null,
          },
        ]
      : []),
    { field: "id", header: "Voucher No", style: { width: "120px" } },
    { field: "bank", header: "Bank" },
    {
      field: "party",
      header: "Description",
      body: (r) => (
        <>
          <div>{r.party}</div>
          {r.problem && (
            <div className="text-warning small">
              <i className="ti ti-alert-triangle me-1" />
              {r.problem}
            </div>
          )}
          {r.error && <div className="text-danger small">{r.error}</div>}
        </>
      ),
    },
    { field: "remarks", header: "Remarks" },
    { header: "Net Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.net) },
    {
      header: "Status",
      style: { width: "170px" },
      body: (r) => (
        <div className="d-flex flex-wrap gap-1">
          <Badge text={r.statusText} className={STATUS_BADGE[r.state] || "bg-secondary"} />
          {r.uploaded && <Badge text="In a file" className="bg-info" />}
        </div>
      ),
    },
    { header: "Auth Pending", body: (r) => r.pendingWith || "-" },
  ];

  return (
    <>
      <SetupHeader
        entry={entry}
        title={TITLE}
        meta={<VoucherMeta voucher={null} context={page.context} badges={STATUS_BADGE} />}
        note={`Maha Pay payments of ${isoText(date)}. Authorized ones not yet in a file can be ticked.`}
      >
        <div style={{ minWidth: 220 }}>
          <SDLCalendar
            id="epp-mh-date"
            value={isoToDate(date)}
            onChange={(d) => d && load(toISODate(d))}
            maxDate={new Date()}
            allowAllDates
            showHolidays={false}
            disabled={loading || busy}
          />
        </div>
      </SetupHeader>
      <div className="card">
        <div className="card-body">
          <SDLDataTable
            data={rows}
            columns={columns}
            dataKey="id"
            rows={50}
            loading={loading}
            tableStyle={{ minWidth: "980px" }}
            emptyMessage={`No Maha Pay payments of ${page.context.site} on ${isoText(date)}.`}
          />
          <div className="epp-jv-totals">
            <div>
              <span className="text-muted">Total</span>
              <strong>{money(page.total)}</strong>
            </div>
            {canEdit && (
              <div>
                <span className="text-muted">Ticked ({ticked.length})</span>
                <strong>{money(tickedNet)}</strong>
              </div>
            )}
          </div>
          {canEdit && (
            <div className="d-flex flex-column align-items-center gap-1 mt-3">
              <button type="button" className="btn btn-success" onClick={make} disabled={busy || loading || !pickable.length}>
                <i className="ti ti-file-text me-1" />
                {busy ? "Processing..." : "Create Payment Text File"}
              </button>
              {errors.ids && <div className="text-danger small">{errors.ids}</div>}
              {!pickable.length && <div className="form-text">No payment of this day can go in a file now.</div>}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

/*
 * EPP > Accounts > Payment > Mahapay Upload (old payment_asonlist.php): a day's Maha Pay payments of
 * the site. Tick the authorized ones not yet in a file and Create Payment Text File: the bank's
 * upload file is downloaded and they are marked done. A salary payment gets one line per employee.
 */
const EppMahapayUpload = ({ entry }) => {
  const version = useEppContextVersion();
  return <MahapayBody key={version} entry={entry} />;
};

export default EppMahapayUpload;
