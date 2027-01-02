import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { getPdo, getPdoInvoice, getPdoList, savePdo, searchPdo } from "../../../services/eppPdoService";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppHeaderControls from "../../../components/common/EppHeaderControls";
import EppYearTable from "../../../components/common/EppYearTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import PdoDocsModal from "./PdoDocsModal";
import { PDO_BADGE, PDO_STEPS, REPLACEMENT, pdoFormOf } from "./pdoUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "PDO Entry";
const FAILED = { failed: true, pdos: [], pdo: null, can: "", docs: [], docKinds: [], options: {}, sizes: {} };
// Searched selects: form field -> look-up kind.
const SEARCHED = { product: "item", manager: "mgr", mktEmp: "mkt", sstk: "cust" };
const NO_OPTS = { product: [], manager: [], mktEmp: [], sstk: [] };
const DOC_TITLES = { C: "Complaint Attachments", R: "HCS Report Attachments", D: "Dispatch Copy" };

/** The list's columns (table view and Pending with me). */
const COLUMNS = [
  { field: "code", header: "Reference No", sortable: true, style: { width: "130px" }, className: "fw-semibold" },
  {
    field: "regDate",
    header: "Registered",
    sortable: true,
    style: { width: "115px" },
    className: "text-nowrap",
    body: (r) => showDate(r.regDate) || "-",
  },
  { field: "consumer", header: "Consumer", sortable: true },
  { field: "product", header: "Product", sortable: true, body: (r) => r.product || "-" },
  {
    field: "statusText",
    header: "Status",
    sortable: true,
    style: { width: "200px" },
    body: (r) => <Badge text={r.statusText} className={PDO_BADGE[r.status] || "bg-secondary"} />,
  },
  { field: "holderName", header: "With", style: { width: "170px" }, body: (r) => r.holderName || "-" },
];

/* A section heading inside the card. */
const Section = ({ icon, title, note }) => (
  <div className="epp-enq-section mt-3">
    <h6>
      <i className={`ti ${icon}`} /> {title}
      {note && <span className="text-muted small fw-normal ms-2">{note}</span>}
    </h6>
  </div>
);

/* The attachments button of a section. */
const DocsButton = ({ kind, docs, onOpen, disabled }) => (
  <button type="button" className="btn btn-outline-secondary mt-3" onClick={() => onOpen(kind)} disabled={disabled}>
    <i className="ti ti-paperclip me-1" />
    {DOC_TITLES[kind]} ({docs.filter((d) => d.kind === kind).length})
  </button>
);

/* A part's fields; read-only unless its holder is filling it in. */
const PdoGrid = ({ fields, editable, values, setField, errors, sizes, lock }) => (
  <VendorGrid
    fields={fields}
    values={values}
    setField={setField}
    errors={errors}
    disabled={!editable || lock}
    sizes={sizes}
    idPrefix="epp-pdo"
  />
);

/** Options with the chosen one(s) kept in. */
const withChosen = (list, chosen) => {
  const base = list || [];
  return chosen && !base.some((o) => o.value === chosen.value) ? [chosen, ...base] : base;
};

/*
 * EPP > QA > Transaction > PDO Entry (old pdo_epp_edit.php): a consumer's product complaint and its hand-overs,
 * HCS -> QC -> HCS -> Marketing -> HCS -> closed. Everyone with access sees the whole complaint; only its holder fills
 * in their part, Saves, and Sends it on (a Hub task for the next person). From the menu: the picker (the year's PDOs),
 * "Pending with me" (the open ones I hold) and the table toggle (the year's PDOs); an empty form registers a new one.
 * Opened from a task ("pdo_hcs", "pdo_qc", "pdo_mkt"): that PDO.
 */
const EppPdo = ({ entry, task }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getPdo response | FAILED
  const [form, setForm] = useState(pdoFormOf(null));
  const [errors, setErrors] = useState({});
  const [opts, setOpts] = useState(NO_OPTS);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | save | send
  const [view, setView] = useState("form"); // form | table | pending
  const [docKind, setDocKind] = useState("");
  const seq = useRef(0);
  const timers = useRef({});

  // A searched select's matches for what is typed (the latest answer only, a moment after typing stops).
  function find(field, q) {
    clearTimeout(timers.current[field]);
    timers.current[field] = setTimeout(
      () => {
        const mine = (timers.current[`${field}Seq`] || 0) + 1;
        timers.current[`${field}Seq`] = mine;
        searchPdo(SEARCHED[field], q || "")
          .then((res) => {
            if (mine !== timers.current[`${field}Seq`] || !res?.status) return;
            setOpts((p) => {
              const kept = p[field].filter((o) => o.value === timers.current[`${field}Value`]);
              const found = res.data || [];
              return { ...p, [field]: [...kept.filter((c) => !found.some((f) => f.value === c.value)), ...found] };
            });
          })
          .catch(() => {});
      },
      q ? 300 : 0,
    );
  }

  const show = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    const next = pdoFormOf(res.pdo, res.today ?? data?.today);
    setForm(next);
    setErrors({});
    const chosen = res.chosen || {};
    setOpts(Object.fromEntries(Object.keys(SEARCHED).map((k) => [k, chosen[k] ? [chosen[k]] : []])));
    Object.keys(SEARCHED).forEach((k) => {
      timers.current[`${k}Value`] = next[k];
    });
    // The first matches of the part to fill in, before anything is typed.
    const part = res.can ?? "";
    if (part === "entry" || part === "toQc") ["product", "manager"].forEach((k) => find(k, ""));
    if (part === "toMkt") find("mktEmp", "");
    if (part === "mkt") find("sstk", "");
  };

  const fail = (error) => {
    handleError(error, { context: TITLE, fallback: "Unable to load the PDO." });
    setData((prev) => prev || FAILED);
  };

  const load = async (ref = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getPdo(ref), "Unable to load the PDO.");
      if (mine !== seq.current) return;
      show(res);
      setView("form");
    } catch (error) {
      if (mine === seq.current && !error?.cancelled) fail(error);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getPdo(taskMode ? task.tranCode : "")
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the PDO.")))
      .catch((error) => mine === seq.current && !error?.cancelled && fail(error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach((v) => typeof v === "number" && clearTimeout(v));
  }, []);

  const pdo = data?.pdo || null;
  const can = data?.can || "";
  const step = PDO_STEPS[can];

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, pdo: null, chosen: {}, can: p?.access === "edit" ? "entry" : "", docs: [], docKinds: [] }));
    setForm(pdoFormOf(null, data?.today));
    setOpts(NO_OPTS);
    setErrors({});
    setBusy("");
    setView("form");
    if (data?.access === "edit") ["product", "manager"].forEach((k) => find(k, ""));
  };

  const setField = (name, value) => {
    const v = value ?? "";
    setForm((p) => {
      const next = { ...p, [name]: v };
      if (name === "product") next.division = opts.product.find((o) => o.value === v)?.division || "";
      return next;
    });
    setErrors((p) => ({ ...p, [name]: "" }));
    if (SEARCHED[name]) timers.current[`${name}Value`] = v;
    if (name === "soNo") {
      // The order's invoice, filled in a moment after typing stops (as the old page on leaving the field).
      clearTimeout(timers.current.so);
      const so = String(v).trim();
      if (so) {
        timers.current.so = setTimeout(() => {
          getPdoInvoice(so)
            .then((res) => {
              const inv = res?.status ? res.data : null;
              if (inv) setForm((p) => (p.soNo.trim() === so ? { ...p, ...inv } : p));
            })
            .catch(() => {});
        }, 600);
      }
    }
  };

  const run = async (action) => {
    if (busy) return;
    if (action === "send" && !(await confirmAction(step.ask, pdo ? `PDO ${pdo.ref}` : form.consName))) return;
    const mine = ++seq.current;
    setBusy(action);
    try {
      const res = await savePdo(action, pdo?.ref || "", can, form);
      const next = ok(res, "Unable to save the PDO.");
      if (mine !== seq.current) return;
      notifySuccess(res.message);
      // The picker and the pending count change with a new or sent PDO.
      const page = taskMode ? {} : ok(await getPdo(next.pdo.ref), "Unable to load the PDO.");
      if (mine !== seq.current) return;
      show({ ...page, ...next });
      if (action === "send") window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback: "Unable to save the PDO." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  if (data === null) return <SDLPageLoader />;

  const o = data.options || {};
  const sizes = data.sizes || {};
  const chosen = data.chosen || {};
  const docs = data.docs || [];
  const status = pdo?.status || 0;
  const replace = form.action === REPLACEMENT;
  const lock = Boolean(busy);
  const entryEdit = can === "entry" || can === "toQc";
  const pickerOptions = withChosen(
    data.pdos,
    pdo ? { value: pdo.ref, label: `${pdo.ref} - ${pdo.consName} - ${pdo.statusText}` } : null,
  );
  const common = { values: form, setField, errors, sizes, lock };

  const entryPart = (
    <>
      <Section icon="ti-user" title="Consumer" />
      <PdoGrid
        {...common}
        editable={entryEdit}
        fields={[
          ["consName", "Consumer Name", "formula", null, true, "col-lg-3 col-md-6"],
          ["consContact", "Contact (Mobile)", "formula", null, false, "col-lg-3 col-md-6"],
          ["consContact2", "Contact (Alternate)", "formula", null, false, "col-lg-3 col-md-6"],
          ["consEmail", "Consumer Email", "email", null, false, "col-lg-3 col-md-6"],
          ["consAddress", "Consumer Address", "formulaArea", null, true, "col-lg-12"],
        ]}
      />
      <Section icon="ti-message-report" title="Complaint" />
      <PdoGrid
        {...common}
        editable={entryEdit}
        fields={[
          ["source", "Complaint Source", "select", o.sources, true, "col-lg-3 col-md-6", { disabled: Boolean(pdo) }],
          ["nature", "Nature Of Complaint", "select", o.natures, false, "col-lg-3 col-md-6"],
          ["received", "Physical PDO Received", "select", o.received, false, "col-lg-3 col-md-6"],
          ["compDate", "Complaint Date", "date", null, true, "col-lg-3 col-md-6"],
          ["complaint", "Complaint Description", "formulaArea", null, true, "col-lg-12"],
        ]}
      />
      <Section icon="ti-package" title="Product" />
      <PdoGrid
        {...common}
        editable={entryEdit}
        fields={[
          [
            "product",
            "Product",
            "select",
            opts.product,
            true,
            "col-lg-6 col-md-12",
            { onSearch: (t) => find("product", t), placeholder: "Type to search products" },
          ],
          ["division", "Division", "text", null, false, "col-lg-3 col-md-6", { disabled: true }],
          ["batchNo", "Product Batch", "text", null, false, "col-lg-3 col-md-6"],
          ["mfgDate", "MFG Date", "date", null, false, "col-lg-3 col-md-6"],
          ["units", "Units", "number", null, false, "col-lg-3 col-md-6"],
          ["store", "Purchase Store Name", "formula", null, false, "col-lg-6 col-md-12"],
          o.regions?.length
            ? ["region", "Region", "select", o.regions, false, "col-lg-3 col-md-6"]
            : ["region", "Region", "text", null, false, "col-lg-3 col-md-6"],
          ["hq", "HQ", "text", null, false, "col-lg-3 col-md-6"],
          [
            "manager",
            "Concern Manager",
            "select",
            opts.manager,
            false,
            "col-lg-6 col-md-12",
            { onSearch: (t) => find("manager", t), placeholder: "Type to search managers" },
          ],
          ["hcsEmp", "PDO Forwarded To (HCS)", "select", withChosen(o.hcs, chosen.hcsEmp), true, "col-lg-6 col-md-12"],
        ]}
      />
      {pdo ? (
        <DocsButton kind="C" docs={docs} onOpen={setDocKind} disabled={lock} />
      ) : (
        entryEdit && <div className="form-text mt-2">Save the PDO first to add its attachments.</div>
      )}
    </>
  );

  const toQcPart = status >= 2 && (
    <>
      <Section
        icon="ti-arrow-forward"
        title="HCS To QC"
        note={pdo.qcFwdDate && `Forwarded ${showDate(pdo.qcFwdDate)}`}
      />
      <PdoGrid
        {...common}
        editable={can === "toQc"}
        fields={[
          ["recDate", "PDO Received Date", "date", null, false, "col-lg-3 col-md-6"],
          ["qcEmp", "PDO Forward To QC", "select", withChosen(o.qc, chosen.qcEmp), true, "col-lg-6 col-md-12"],
        ]}
      />
    </>
  );

  const qcPart = status >= 4 && (
    <>
      <Section icon="ti-flask" title="QC To HCS" note={pdo.qcDate && `Sent ${showDate(pdo.qcDate)}`} />
      <PdoGrid
        {...common}
        editable={can === "qc"}
        fields={[
          ["qcRemark", "SDL QC Observation", "formulaArea", null, true, "col-lg-6"],
          ["oplRemark", "OPL QC Observation", "formulaArea", null, false, "col-lg-6"],
        ]}
      />
    </>
  );

  const toMktPart = status >= 6 && (
    <>
      <Section
        icon="ti-arrow-forward"
        title="HCS To Marketing"
        note={pdo.mktFwdDate && `Forwarded ${showDate(pdo.mktFwdDate)}`}
      />
      <PdoGrid
        {...common}
        editable={can === "toMkt"}
        fields={[
          [
            "mktEmp",
            "PDO Forward To Marketing",
            "select",
            opts.mktEmp,
            true,
            "col-lg-6 col-md-12",
            { onSearch: (t) => find("mktEmp", t), placeholder: "Type to search employees" },
          ],
          ["action", "HCS Remark To Marketing", "select", o.actions, true, "col-lg-6 col-md-12"],
          ["dmRemark", "Remark For DM", "formulaArea", null, false, "col-lg-12"],
        ]}
      />
      <DocsButton kind="R" docs={docs} onOpen={setDocKind} disabled={lock} />
    </>
  );

  const mktPart = status >= 8 && (
    <>
      <Section
        icon="ti-building-store"
        title="Marketing To HCS"
        note={pdo.mktDate && `Sent ${showDate(pdo.mktDate)}`}
      />
      <PdoGrid
        {...common}
        editable={can === "mkt"}
        fields={[
          [
            "sstk",
            "Super Stockist",
            "select",
            opts.sstk,
            true,
            "col-lg-6 col-md-12",
            { onSearch: (t) => find("sstk", t), placeholder: "Type to search customers" },
          ],
          ...(replace
            ? [
                ["soNo", "Sales Order Number", "text", null, true, "col-lg-3 col-md-6"],
                ["invoiceNo", "Invoice Number", "text", null, true, "col-lg-3 col-md-6"],
                ["invoiceDate", "Invoice Date", "date", null, true, "col-lg-3 col-md-6"],
              ]
            : [
                ["creditNote", "Credit Note", "text", null, true, "col-lg-3 col-md-6"],
                ["cnDate", "Credit Note Date", "date", null, true, "col-lg-3 col-md-6"],
              ]),
          ["msgToHcs", "Message To HCS", "formulaArea", null, false, "col-lg-12"],
        ]}
      />
    </>
  );

  const closePart = status >= 10 && (
    <>
      <Section icon="ti-circle-check" title="HCS Closing" note={pdo.endDate && `Closed ${showDate(pdo.endDate)}`} />
      <PdoGrid
        {...common}
        editable={can === "close"}
        fields={[
          ...(replace
            ? [
                ["newMfgDate", "MFG Date (Replacement)", "date", null, true, "col-lg-3 col-md-6"],
                ["replDate", "Replacement Date", "date", null, true, "col-lg-3 col-md-6"],
                ["newBatchNo", "New Product Batch Number", "text", null, true, "col-lg-3 col-md-6"],
                [
                  "replBy",
                  "Replacement Given By",
                  "select",
                  withChosen(o.qc, chosen.replBy),
                  true,
                  "col-lg-3 col-md-6",
                ],
              ]
            : []),
          ["closeRemarks", "Closing Remarks", "formulaArea", null, true, "col-lg-12"],
        ]}
      />
      <DocsButton kind="D" docs={docs} onOpen={setDocKind} disabled={lock} />
    </>
  );

  const formPart = (
    <form
      className="epp-vnd-inline-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (step) run("save");
      }}
    >
      {entryPart}
      {toQcPart}
      {qcPart}
      {toMktPart}
      {mktPart}
      {closePart}
      <div className="epp-vnd-form-actions">
        {step && <SaveButton type="submit" isSubmitting={busy === "save"} disabled={lock} />}
        {step && (
          <button type="button" className="btn btn-warning" onClick={() => run("send")} disabled={lock}>
            <i className={`ti ${step.icon} me-1`} />
            {busy === "send" ? "Sending..." : step.send}
          </button>
        )}
        {!taskMode && <CancelButton onClick={startNew} disabled={lock} />}
      </div>
    </form>
  );

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? task.name || TITLE : screenName;
  const controlsOff = data.failed || loading || lock;
  const pending = Number(data.pendingCount || 0);

  return (
    <>
      <EppPageHeader
        title={pageTitle}
        meta={pdo && <Badge text={pdo.statusText} className={PDO_BADGE[pdo.status] || "bg-secondary"} />}
      >
        {!taskMode && (
          <EppHeaderControls
            picker={{
              value: pdo?.ref || "",
              options: pickerOptions,
              onChange: (next) => next && next !== pdo?.ref && load(next),
              placeholder: `PDOs of the year (${(data.pdos || []).length})`,
              isClearable: false,
              isDisabled: controlsOff,
            }}
            table={{
              view: view === "table" ? "table" : "form",
              onToggle: () => (view === "table" ? setView("form") : setView("table")),
              disabled: controlsOff,
            }}
          >
            <button
              type="button"
              className={`btn ${view === "pending" ? "btn-secondary" : "btn-outline-primary"} text-nowrap`}
              onClick={() => setView(view === "pending" ? "form" : "pending")}
              disabled={controlsOff}
            >
              Pending With Me ({pending})
            </button>
          </EppHeaderControls>
        )}
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {loading ? (
            <SDLPageLoader />
          ) : view !== "form" && !taskMode ? (
            <EppYearTable
              key={view}
              load={() => getPdoList(view === "pending" ? "pending" : "year")}
              codeOf={(r) => r.ref}
              columns={COLUMNS}
              onOpen={(ref) => load(ref)}
              view={view === "table"}
              context={TITLE}
              what="the PDOs"
              monthBy="regDate"
              noun="PDO(s)"
            />
          ) : (
            <>
              {lock && <SDLPageLoader />}
              {pdo && (
                <div className="epp-enq-info">
                  <span>
                    PDO <b>{pdo.ref}</b>
                  </span>
                  <span>
                    Registered <b>{showDate(pdo.regDate)}</b>
                    {pdo.createdName && ` by ${pdo.createdName}`}
                  </span>
                  {pdo.changedOn && <span>Last changed {pdo.changedOn}</span>}
                </div>
              )}
              {pdo && !step && status !== 14 && (
                <div className="alert alert-info py-2">This PDO is with someone else now; you can only view it.</div>
              )}
              {pdo || can === "entry" ? (
                formPart
              ) : (
                <div className="text-muted py-4 text-center">Choose a PDO above, or open it from your task.</div>
              )}
            </>
          )}
        </div>
      </div>

      {docKind && pdo && (
        <PdoDocsModal
          pdoRef={pdo.ref}
          kind={docKind}
          title={DOC_TITLES[docKind]}
          docs={docs}
          canEdit={(data.docKinds || []).includes(docKind)}
          onClose={() => setDocKind("")}
          onChanged={(next) => setData((p) => ({ ...p, docs: next.docs, docKinds: next.docKinds }))}
        />
      )}
    </>
  );
};

export default EppPdo;
