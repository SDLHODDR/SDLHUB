import { Fragment, useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { handleError } from "../../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import EppModal from "../../../components/common/EppModal";
import {
  getBalConf,
  getBalConfPreview,
  getBalConfRows,
  getBalConfSubTypes,
  sendBalConf,
} from "../../../services/eppAcctSetupService";
import { DateField, FieldError, FieldLabel, SelectField } from "../../attendance/AttendanceFields";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import BalConfDocs from "./BalConfDocs";
import SetupHeader from "./SetupHeader";
import { useEppContextVersion } from "./setupUtils";
import "../accounts.css";

const NO_DETAILS = { auditor: "", represented: "", replyBy: "", signatory: "", cc: "" };
const FILTER_FIELDS = ["type", "sub", "date"];
const DETAIL_FIELDS = Object.keys(NO_DETAILS);

// The typed mail details are remembered in this browser, per fin entity and sundry type
// (customers and suppliers have different signatories and copy-to lists).
const storeKey = (fin, type) => `epp.balconf.${fin || ""}.${type}`;
const loadDetails = (fin, type) => {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey(fin, type)) || "null");
    return saved ? { ...NO_DETAILS, ...saved, replyBy: "" } : { ...NO_DETAILS };
  } catch {
    return { ...NO_DETAILS };
  }
};
const saveDetails = (fin, type, d) => {
  try {
    const { auditor, represented, signatory, cc } = d;
    localStorage.setItem(storeKey(fin, type), JSON.stringify({ auditor, represented, signatory, cc }));
  } catch {
    /* storage blocked: nothing to remember */
  }
};

/** A mail line with **bold** parts. */
const Bold = ({ text }) =>
  text.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <Fragment key={i}>{part}</Fragment>));

const TextField = ({ name, label, required, value, onChange, error, disabled, placeholder, maxLength }) => (
  <>
    <FieldLabel label={label} required={required} htmlFor={`bcm-${name}`} />
    <input
      id={`bcm-${name}`}
      type="text"
      className={`form-control${error ? " is-invalid" : ""}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      placeholder={placeholder}
      maxLength={maxLength}
    />
    <FieldError error={error} />
  </>
);

/** The mail a party would get with the details typed so far. */
const PreviewModal = ({ filter, row, details, onClose }) => {
  const [mail, setMail] = useState(null);

  useEffect(() => {
    let active = true;
    getBalConfPreview(filter, row.code, details)
      .then((res) => active && setMail(ok(res, "Unable to load the mail.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Balance Confirmation", fallback: "Unable to load the mail." });
        setMail({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [filter, row.code, details]);

  return (
    <EppModal title="Mail Format" subtitle={row.name} size="lg" onClose={onClose}>
      {!mail ? (
        <div className="text-center py-4">
          <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
        </div>
      ) : mail.failed ? (
        <p className="text-muted mb-0">Unable to load the mail.</p>
      ) : (
        <>
          <dl className="epp-pdcm-mailhead">
            <dt>To</dt>
            <dd>{mail.to || <span className="text-danger">No e-mail address - this party is left out when mailing.</span>}</dd>
            {mail.cc?.length > 0 && (
              <>
                <dt>Cc</dt>
                <dd>{mail.cc.join(", ")}</dd>
              </>
            )}
            <dt>Subject</dt>
            <dd className="fw-semibold">{mail.subject}</dd>
          </dl>
          <div className="epp-pdcm-mailbody">
            {mail.paras.map((p, i) => (
              <p key={i}>
                <Bold text={p} />
              </p>
            ))}
          </div>
          <p className="text-muted fs-13 mb-0">
            <i className="ti ti-paperclip me-1" />
            Attached: the party&apos;s ageing as on the date and its ledger for the year (PDF).
          </p>
        </>
      )}
    </EppModal>
  );
};

/** The page for one EPP site (remounted when the site is changed). */
const BalConfBody = ({ entry }) => {
  const [data, setData] = useState(null); // { site, fin, types, date, mailOn } | { failed }
  const [form, setForm] = useState({ type: "", sub: "", date: "" });
  const [subs, setSubs] = useState([]);
  const [details, setDetails] = useState(NO_DETAILS);
  const [filter, setFilter] = useState(null); // the search the rows are for
  const [yearStart, setYearStart] = useState("");
  const [rows, setRows] = useState(null);
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [docs, setDocs] = useState(null); // { row, first }: the ageing / ledger viewer
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState(null); // { row, details }
  const filterRef = useRef(null);
  const detailsRef = useRef(null);
  const seq = useRef(0);
  const typed = useRef(details); // the table keeps its first row actions; they read the details from here
  useEffect(() => {
    typed.current = details;
  }, [details]);

  useEffect(() => {
    let active = true;
    getBalConf()
      .then((res) => {
        if (!active) return;
        const value = ok(res, "Unable to load the page.");
        setData(value);
        setForm((p) => ({ ...p, date: value.date || "" }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Balance Confirmation", fallback: "Unable to load the page." });
        setData({ failed: true, types: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const clearList = () => {
    seq.current += 1;
    setLoading(false);
    setFilter(null);
    setRows(null);
    setSelected([]);
    setSearch("");
  };

  const showRows = (list) => {
    setRows(list.map((r) => ({ ...r, balanceN: Number(r.balance) || 0 })));
    setSelected([]);
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
    clearList();
  };

  const chooseType = async (value) => {
    setForm((p) => ({ ...p, type: value, sub: "" }));
    setErrors({});
    setSubs([]);
    clearList();
    setDetails(value ? loadDetails(data.fin, value) : NO_DETAILS);
    if (!value) return;
    const mine = seq.current;
    try {
      const res = ok(await getBalConfSubTypes(value), "Unable to load the sub types.");
      if (mine !== seq.current) return;
      setSubs(res.subs || []);
      if (res.subs?.length === 1) setForm((p) => ({ ...p, sub: res.subs[0].value }));
    } catch (error) {
      if (mine === seq.current) handleError(error, { context: "Balance Confirmation", fallback: "Unable to load the sub types." });
    }
  };

  const getData = async () => {
    const next = {};
    if (!form.type) next.type = "Please select the sundry type.";
    else if (!form.sub) next.sub = "Please select the sub type.";
    if (!form.date) next.date = "Please enter the date.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(filterRef.current);
      return;
    }
    clearList();
    const mine = seq.current;
    setLoading(true);
    try {
      const res = ok(await getBalConfRows(form), "Unable to load the balances.");
      if (mine !== seq.current) return;
      setFilter(res.filter);
      setYearStart(res.yearStart || "");
      showRows(res.rows || []);
    } catch (error) {
      if (mine !== seq.current) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Balance Confirmation", fallback: "Unable to load the balances." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const setDetail = (name, value) => {
    setDetails((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const reset = () => {
    clearList();
    setForm({ type: "", sub: "", date: data.date || "" });
    setSubs([]);
    setDetails(NO_DETAILS);
    setErrors({});
  };

  const handleSend = async () => {
    const next = {};
    if (!details.auditor.trim()) next.auditor = "Please enter the auditors.";
    if (!details.represented.trim()) next.represented = "Please enter who represents the auditors.";
    if (!details.replyBy) next.replyBy = "Please enter the reply-by date.";
    if (!details.signatory.trim()) next.signatory = "Please enter the signatory.";
    if (!selected.length) next.codes = "Please tick the parties to mail.";
    setErrors(next);
    if (Object.keys(next).length) {
      if (DETAIL_FIELDS.some((f) => next[f])) focusFirstInvalid(detailsRef.current);
      return;
    }
    const noEmail = selected.filter((r) => !r.email).length;
    const yes = await confirmAction(
      "Send the balance confirmation mail?",
      `To ${selected.length - noEmail} part(ies), each with their ageing and ledger.` +
        (noEmail ? ` ${noEmail} ticked part(ies) have no e-mail address and will be left out.` : ""),
    );
    if (!yes) return;
    setSending(true);
    try {
      const res = await sendBalConf(
        filter,
        details,
        selected.map((r) => r.code),
      );
      const saved = ok(res, "Unable to send the mails.");
      saveDetails(data.fin, filter.type, details);
      notifySuccess(res.message);
      showRows(saved.rows || []);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        if (DETAIL_FIELDS.some((f) => fe[f])) focusFirstInvalid(detailsRef.current);
        else if (FILTER_FIELDS.some((f) => fe[f])) focusFirstInvalid(filterRef.current);
      } else handleError(error, { context: "Balance Confirmation", fallback: "Unable to send the mails." });
    } finally {
      setSending(false);
    }
  };

  if (data === null) return <SDLPageLoader />;
  const busy = loading || sending || data.failed;
  const typeLabel = data.types.find((t) => t.value === filter?.type)?.label || "Party";

  const q = search.trim().toLowerCase();
  const shown = (rows || []).filter((r) => !q || [r.code, r.name, r.city, r.email].some((v) => String(v || "").toLowerCase().includes(q)));

  const columns = [
    { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
    { field: "code", header: "Code", sortable: true, style: { width: "12%" }, className: "text-nowrap" },
    {
      field: "name",
      header: "Name",
      sortable: true,
      body: (r) => (
        <div title={r.email || "No e-mail address"}>
          <div className="fw-semibold">{r.name}</div>
          {r.mailedOn && (
            <div className="epp-pdcm-mailed">
              <i className="ti ti-mail-check me-1" />
              Mailed {r.mailedOn}
            </div>
          )}
          {!r.email && <div className="epp-pdcm-mailed text-danger">No e-mail address</div>}
        </div>
      ),
    },
    { field: "city", header: "City", sortable: true, style: { width: "16%" } },
    {
      field: "balanceN",
      header: "Total Amount",
      sortable: true,
      style: { width: "14%" },
      className: "text-end text-nowrap",
      body: (r) => r.balance,
    },
    {
      header: "",
      style: { width: "136px" },
      body: (r) => (
        <SDLActionButtons
          row={r}
          actions={[
            {
              key: "mail",
              label: "Mail format",
              icon: "ti ti-mail",
              className: "btn-outline-info",
              onClick: (row) => setPreview({ row, details: typed.current }),
              disabled: () => sending,
            },
            {
              key: "ageing",
              label: "Ageing",
              icon: "ti ti-file-text",
              className: "btn-outline-danger",
              onClick: (row) => setDocs({ row, first: "ageing" }),
              disabled: () => sending,
            },
            {
              key: "ledger",
              label: "Ledger",
              icon: "ti ti-notebook",
              className: "btn-outline-primary",
              onClick: (row) => setDocs({ row, first: "ledger" }),
              disabled: () => sending,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <SetupHeader entry={entry} title="Balance Confirmation" />
      <div className="card">
        <div className="card-body">
          {!data.failed && !data.mailOn && (
            <div className="alert alert-warning py-2">
              Sending balance confirmation mails from the new EPP isn&apos;t switched on yet (EPP_BALCONF_MAIL in the server
              settings). The list, mail formats, ageing and ledger work.
            </div>
          )}
          <h5 className="mb-3">
            Balance Confirmation Mail
            {data.site && <span className="text-muted fw-normal ms-2">Site {data.site}</span>}
          </h5>

          <div className="epp-bcm-filters" ref={filterRef}>
            <div>
              <SelectField
                label="Sundry Type"
                required
                value={form.type}
                options={data.types}
                onChange={chooseType}
                error={errors.type}
                disabled={busy && !loading}
                placeholder="Please select"
              />
            </div>
            <div>
              <SelectField
                label="Sub Type"
                required
                value={form.sub}
                options={subs}
                onChange={(v) => setField("sub", v)}
                error={errors.sub}
                disabled={busy || !form.type}
                placeholder="Please select"
              />
            </div>
            <div>
              <DateField
                label="Date"
                required
                value={form.date}
                onChange={(v) => setField("date", v)}
                error={errors.date}
                disabled={sending || data.failed}
              />
            </div>
            <div className="epp-bcm-get">
              <button type="button" className="btn btn-primary" onClick={getData} disabled={busy}>
                {loading ? (
                  <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
                ) : (
                  <i className="ti ti-search me-1" />
                )}
                Get Data
              </button>
            </div>
          </div>

          {!filter && !loading && !data.failed && (
            <p className="text-muted mb-0">Select the sundry type, sub type and date, then Get Data.</p>
          )}

          {(filter || loading) && (
            <>
              <div className="epp-bcm-details" ref={detailsRef}>
                <h6>Mail details</h6>
                <div>
                  <TextField
                    name="auditor"
                    label="Auditors"
                    required
                    value={details.auditor}
                    onChange={(v) => setDetail("auditor", v)}
                    error={errors.auditor}
                    disabled={sending}
                    maxLength={150}
                  />
                </div>
                <div>
                  <TextField
                    name="represented"
                    label="Represented By"
                    required
                    value={details.represented}
                    onChange={(v) => setDetail("represented", v)}
                    error={errors.represented}
                    disabled={sending}
                    placeholder="Name <e-mail>"
                    maxLength={200}
                  />
                </div>
                <div>
                  <DateField
                    label="Reply By"
                    required
                    value={details.replyBy}
                    onChange={(v) => setDetail("replyBy", v)}
                    error={errors.replyBy}
                    disabled={sending}
                    minDate={filter?.date}
                  />
                </div>
                <div>
                  <TextField
                    name="signatory"
                    label="Signatory"
                    required
                    value={details.signatory}
                    onChange={(v) => setDetail("signatory", v)}
                    error={errors.signatory}
                    disabled={sending}
                    maxLength={100}
                  />
                </div>
                <div className="epp-bcm-wide">
                  <TextField
                    name="cc"
                    label="Copy To (Cc)"
                    value={details.cc}
                    onChange={(v) => setDetail("cc", v)}
                    error={errors.cc}
                    disabled={sending}
                    placeholder="E-mail addresses, separated by commas"
                    maxLength={1000}
                  />
                </div>
              </div>

              <div className="epp-pdcm-legend">
                <span>
                  <b>{rows ? rows.length : 0}</b> {typeLabel.toLowerCase()}(s)
                  {selected.length > 0 && ` · ${selected.length} ticked`}
                </span>
                <span>
                  <span className="swatch epp-bcm-swatch-mailed" />
                  Mailed for this date
                </span>
                <span>
                  <span className="swatch epp-pdcm-swatch-noemail" />
                  No e-mail address
                </span>
                <span className="ms-auto epp-pdcm-search">
                  <SDLSearch value={search} onChange={setSearch} placeholder="Search..." className="mb-0" />
                </span>
              </div>
              <div className={errors.codes ? "is-invalid" : ""}>
                <SDLDataTable
                  data={shown}
                  columns={columns}
                  dataKey="code"
                  loading={loading}
                  rows={50}
                  removableSort
                  selectionMode="checkbox"
                  selection={selected}
                  onSelectionChange={(e) => {
                    setSelected(e.value);
                    setErrors((p) => ({ ...p, codes: "" }));
                  }}
                  rowClassName={(r) => (!r.email ? "epp-pdcm-noemail" : r.mailedOn ? "epp-bcm-mailed" : "")}
                  className="epp-pdcm-dt"
                  tableStyle={{ minWidth: "760px" }}
                  emptyMessage={q ? "Nothing matches the search." : "No data found."}
                />
              </div>
              {errors.codes && <div className="invalid-feedback d-block">{errors.codes}</div>}

              <div className="epp-pdcm-foot">
                <div className="epp-pdcm-btns">
                  <SaveButton onClick={handleSend} isSubmitting={sending} disabled={loading || !data.mailOn || !rows?.length}>
                    Send Mail
                  </SaveButton>
                  <CancelButton onClick={reset} disabled={sending} />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {docs && filter && (
        <BalConfDocs filter={filter} yearStart={yearStart} row={docs.row} first={docs.first} onClose={() => setDocs(null)} />
      )}
      {preview && filter && (
        <PreviewModal filter={filter} row={preview.row} details={preview.details} onClose={() => setPreview(null)} />
      )}
    </>
  );
};

/*
 * EPP > Accounts > Transaction Setup > Balance Confirmation (old sundrymail.php): choose the
 * sundry type (customer, supplier or transporter), sub type and date, then Get Data to list the
 * site's parties with their balance on that date; green = mailed for the date, red = no e-mail
 * address. Type the mail details (remembered in this browser), tick parties and Send Mail: each
 * gets the balance confirmation request with their ageing and ledger as PDF. The envelope shows
 * the mail; the other icons open the
 * party's ageing and ledger together, as tabs.
 */
const EppBalConfMail = ({ entry }) => {
  const version = useEppContextVersion();
  return <BalConfBody key={version} entry={entry} />;
};

export default EppBalConfMail;
