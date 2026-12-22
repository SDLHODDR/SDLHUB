import { useEffect, useRef, useState } from "react";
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
  getPdcMail,
  getPdcMailPreview,
  openPdcAgeing,
  openPdcCollection,
  sendPdcMail,
} from "../../../services/eppAcctSetupService";
import { SelectField } from "../../attendance/AttendanceFields";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import SetupHeader from "./SetupHeader";
import { useEppContextVersion } from "./setupUtils";
import "../accounts.css";

/** The mail a customer would get, for either template. */
const PreviewModal = ({ type, row, templates, template, onClose }) => {
  const [shown, setShown] = useState(template || "1");
  const [mail, setMail] = useState({ key: "", value: null });
  const key = `${row.code}/${shown}`;

  useEffect(() => {
    let active = true;
    getPdcMailPreview(type, row.code, shown)
      .then((res) => active && setMail({ key, value: ok(res, "Unable to load the mail.") }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "PDC Mail", fallback: "Unable to load the mail." });
        setMail({ key, value: { failed: true } });
      });
    return () => {
      active = false;
    };
  }, [type, row.code, shown, key]);

  const value = mail.key === key ? mail.value : null;
  return (
    <EppModal title="Mail Format" subtitle={row.name} size="lg" onClose={onClose}>
      <div className="btn-group btn-group-sm mb-3" role="group" aria-label="Mail template">
        {templates.map((t) => (
          <button
            key={t.value}
            type="button"
            className={`btn ${shown === t.value ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => setShown(t.value)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {!value ? (
        <div className="text-center py-4">
          <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
        </div>
      ) : value.failed ? (
        <p className="text-muted mb-0">Unable to load the mail.</p>
      ) : (
        <>
          <dl className="epp-pdcm-mailhead">
            <dt>To</dt>
            <dd>{value.to || <span className="text-danger">No e-mail address - this customer is left out when mailing.</span>}</dd>
            {value.cc?.length > 0 && (
              <>
                <dt>Cc</dt>
                <dd>{value.cc.join(", ")}</dd>
              </>
            )}
            <dt>Subject</dt>
            <dd className="fw-semibold">{value.subject}</dd>
          </dl>
          <div className="epp-pdcm-mailbody">
            {value.paras.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <p className="text-muted fs-13 mb-0">
            <i className="ti ti-paperclip me-1" />
            Attached: the customer&apos;s receivable ageing as on the due date (PDF).
          </p>
        </>
      )}
    </EppModal>
  );
};

/** The page for one EPP site (remounted when the site is changed). */
const PdcMailBody = ({ entry }) => {
  const [data, setData] = useState(null); // { site, company, period, types, templates, mailOn } | { failed }
  const [type, setType] = useState("");
  const [rows, setRows] = useState(null); // null = no type chosen yet
  const [selected, setSelected] = useState([]);
  const [template, setTemplate] = useState("");
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [opening, setOpening] = useState(""); // "report" | customer code of the ageing being opened
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState(null); // row
  const footRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getPdcMail()
      .then((res) => active && setData(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "PDC Mail", fallback: "Unable to load the page." });
        setData({ failed: true, types: [], templates: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const MONEY = ["overdue", "due", "receipt", "total", "discount"];
  // Amounts come as text ("-364.00"); sort on numbers.
  const showRows = (list) => {
    setRows(list.map((r) => ({ ...r, ...Object.fromEntries(MONEY.map((f) => [`${f}N`, Number(r[f]) || 0])) })));
    setSelected([]);
  };

  const chooseType = async (value) => {
    const mine = ++seq.current;
    setType(value);
    setRows(null);
    setSelected([]);
    setSearch("");
    setErrors({});
    if (!value) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = ok(await getPdcMail(value), "Unable to load the customers.");
      if (mine !== seq.current) return;
      setData((p) => ({ ...p, period: res.period, mailOn: res.mailOn }));
      showRows(res.rows || []);
    } catch (error) {
      if (mine === seq.current) handleError(error, { context: "PDC Mail", fallback: "Unable to load the customers." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const reset = () => {
    seq.current += 1;
    setLoading(false);
    setType("");
    setRows(null);
    setSelected([]);
    setTemplate("");
    setSearch("");
    setErrors({});
  };

  const open = async (what, fn) => {
    setOpening(what);
    try {
      await fn();
    } catch (error) {
      handleError(error, { context: "PDC Mail", fallback: "Unable to open the report." });
    } finally {
      setOpening("");
    }
  };

  const handleSend = async () => {
    const next = {};
    if (!selected.length) next.custs = "Please tick the customers to mail.";
    if (!template) next.template = "Please select the mail template.";
    setErrors(next);
    if (Object.keys(next).length) {
      if (next.template) focusFirstInvalid(footRef.current);
      return;
    }
    const noEmail = selected.filter((r) => !r.email).length;
    const label = data.templates.find((t) => t.value === template)?.label || template;
    const yes = await confirmAction(
      "Send the PDC mail?",
      `Template ${label} to ${selected.length - noEmail} customer(s), each with their receivable ageing.` +
        (noEmail ? ` ${noEmail} ticked customer(s) have no e-mail address and will be left out.` : ""),
    );
    if (!yes) return;
    setSending(true);
    try {
      const res = await sendPdcMail(
        type,
        template,
        selected.map((r) => r.code),
      );
      const saved = ok(res, "Unable to send the mails.");
      notifySuccess(res.message);
      showRows(saved.rows || []);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "PDC Mail", fallback: "Unable to send the mails." });
    } finally {
      setSending(false);
    }
  };

  if (data === null) return <SDLPageLoader />;
  const period = data.period || {};
  const busy = loading || sending || data.failed;

  const q = search.trim().toLowerCase();
  const shown = (rows || []).filter((r) => !q || [r.code, r.name, r.email].some((v) => String(v || "").toLowerCase().includes(q)));
  const money = (field, title, sub) => ({
    field: `${field}N`,
    header: (
      <span className="epp-pdcm-th">
        {title}
        {sub && <small>{sub}</small>}
      </span>
    ),
    sortable: true,
    style: { width: "9%" },
    className: "text-end text-nowrap",
    body: (r) => r[field],
  });

  const columns = [
    { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
    { field: "code", header: "Code", sortable: true, style: { width: "8%" }, className: "text-nowrap" },
    {
      field: "name",
      header: "Customer Name",
      sortable: true,
      style: { width: "21%" },
      body: (r) => (
        <div title={[r.email, ...r.cc].filter(Boolean).join(", ") || "No e-mail address"}>
          <div className="fw-semibold">{r.name}</div>
          {r.mailedOn.length > 0 && (
            <div className="epp-pdcm-mailed">
              <i className="ti ti-mail-check me-1" />
              Mailed {r.mailedOn.join(", ")}
            </div>
          )}
          {!r.email && <div className="epp-pdcm-mailed text-danger">No e-mail address</div>}
        </div>
      ),
    },
    money("overdue", "Overdue Amount", `till ${period.cutoffText || ""}`),
    money("due", "Due Amount", `${period.fromText || ""} - ${period.asOnText || ""}`),
    money("receipt", "Receipt Amount", `${period.fromText || ""} - ${period.asOnText || ""}`),
    money("total", "Total Amount"),
    { ...money("discount", "Discount"), style: { width: "6%" } },
    {
      header: "Cheque No",
      style: { width: "15%" },
      body: (r) =>
        r.cheques.length ? (
          <span className="epp-pdcm-cheque" title={r.cheques.join("\n")}>
            {r.cheques[0]}
            {r.cheques.length > 1 && <span className="badge bg-light text-dark ms-1">+{r.cheques.length - 1}</span>}
          </span>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      header: "",
      style: { width: "96px" },
      body: (r) => (
        <SDLActionButtons
          row={r}
          actions={[
            {
              key: "mail",
              label: "Mail format",
              icon: "ti ti-mail",
              className: "btn-outline-info",
              onClick: (row) => setPreview(row),
              disabled: () => sending,
            },
            {
              key: "ageing",
              label: "Receivable ageing",
              icon: "ti ti-file-text",
              className: "btn-outline-danger",
              onClick: (row) => open(row.code, () => openPdcAgeing(type, row.code)),
              loading: (row) => opening === row.code,
              disabled: () => opening !== "" || sending,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <SetupHeader entry={entry} title="PDC Mail" />
      <div className="card">
        <div className="card-body">
          {!data.failed && !data.mailOn && (
            <div className="alert alert-warning py-2">
              Sending PDC mails from the new EPP isn&apos;t switched on yet (EPP_PDC_MAIL in the server settings). The list,
              mail formats and reports work.
            </div>
          )}
          <div className="epp-ts-toolbar">
            <h5 className="mb-0">
              {rows ? `Customers (${rows.length})` : "PDC Customers"}
              {data.site && <span className="text-muted fw-normal ms-2">Site {data.site}</span>}
              {period.asOnText && <span className="text-muted fw-normal ms-2">· Due on {period.asOnText}</span>}
            </h5>
            <div className="epp-ts-picker">
              <SelectField
                value={type}
                options={data.types}
                onChange={chooseType}
                error={errors.type}
                disabled={busy && !loading}
                placeholder="Please select customer type"
              />
            </div>
          </div>

          {!type && !data.failed && <p className="text-muted mb-0">Select the customer type to list its PDC customers.</p>}

          {type && (
            <>
              <div className="epp-pdcm-legend">
                <span>
                  <b>{rows ? rows.length : 0}</b> customer(s)
                  {selected.length > 0 && ` · ${selected.length} ticked`}
                </span>
                <span>
                  <span className="swatch epp-pdcm-swatch-noemail" />
                  No e-mail address
                </span>
                <span className="ms-auto epp-pdcm-search">
                  <SDLSearch value={search} onChange={setSearch} placeholder="Search customers..." className="mb-0" />
                </span>
              </div>
              <div className={errors.custs ? "is-invalid" : ""}>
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
                    setErrors((p) => ({ ...p, custs: "" }));
                  }}
                  rowClassName={(r) => (r.email ? "" : "epp-pdcm-noemail")}
                  className="epp-pdcm-dt"
                  tableStyle={{ minWidth: "980px" }}
                  emptyMessage={q ? "No customer matches the search." : "No data found."}
                />
              </div>
              {errors.custs && <div className="invalid-feedback d-block">{errors.custs}</div>}

              <div className="epp-pdcm-foot" ref={footRef}>
                <div className="epp-pdcm-template">
                  <SelectField
                    label="Mail Template"
                    required
                    value={template}
                    options={data.templates}
                    onChange={(v) => {
                      setTemplate(v);
                      setErrors((p) => ({ ...p, template: "" }));
                    }}
                    error={errors.template}
                    disabled={busy || !rows?.length}
                    placeholder="Please select"
                  />
                </div>
                <div className="epp-pdcm-btns">
                  <SaveButton onClick={handleSend} isSubmitting={sending} disabled={loading || !data.mailOn || !rows?.length}>
                    Send Mail
                  </SaveButton>
                  <button
                    type="button"
                    className="btn btn-outline-info"
                    onClick={() => open("report", () => openPdcCollection(type))}
                    disabled={busy || opening !== "" || !rows?.length}
                  >
                    {opening === "report" ? (
                      <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
                    ) : (
                      <i className="ti ti-file-text me-1" />
                    )}
                    Report
                  </button>
                  <CancelButton onClick={reset} disabled={sending} />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {preview && (
        <PreviewModal type={type} row={preview} templates={data.templates} template={template} onClose={() => setPreview(null)} />
      )}
    </>
  );
};

/*
 * EPP > Accounts > Transaction Setup > PDC Mail (old pdcmail.php): choose the customer type to
 * list the site's PDC customers with what is overdue and due by the next due date (10th, 20th
 * or month end), the receipts since and their active cheques; red = no e-mail address. Tick
 * customers, choose the template and Send Mail: each gets the cheque deposit intimation with
 * their receivable ageing as PDF, as before. The envelope shows the mail, the page icon the
 * ageing; Report = the Collection Report.
 */
const EppPdcMail = ({ entry }) => {
  const version = useEppContextVersion();
  return <PdcMailBody key={version} entry={entry} />;
};

export default EppPdcMail;
