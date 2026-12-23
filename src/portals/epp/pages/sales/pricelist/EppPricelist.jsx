import { useEffect, useMemo, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getPricelist, savePricelist, savePricelistRates } from "../../../services/eppPricelistService";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppTabs from "../../../components/common/EppTabs";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./pricelist.css";

const TITLE = "Pricelist";
const EMPTY = { compId: "", date: "" };
const FAILED = { failed: true, list: [], companies: [], rateDigits: [12, 2] };

const COLUMNS = [
  { field: "company", header: "Company", sortable: true, className: "fw-semibold" },
  {
    field: "date",
    header: "Pricelist Date",
    sortable: true,
    style: { width: "140px" },
    body: (r) => formatDashDate(r.date),
  },
  {
    field: "rates",
    header: "Packs Priced",
    sortable: true,
    style: { width: "140px" },
    className: "text-end",
    alignHeader: "right",
    body: (r) => `${r.rates} / ${r.packs}`,
  },
];

const labelOf = (r) => `${r.company || r.compId} - ${formatDashDate(r.date)}`;

/** Rate typed: digits and one point, at most `dec` decimals (none when 0). */
const cleanRate = (raw, dec) => {
  let v = String(raw ?? "").replace(/[^\d.]/g, "");
  const dot = v.indexOf(".");
  if (dot >= 0)
    v =
      dec > 0
        ? v.slice(0, dot + 1) +
          v
            .slice(dot + 1)
            .replace(/\./g, "")
            .slice(0, dec)
        : v.slice(0, dot);
  return v;
};

const sameRate = (a, b) => (a === "" || b === "" ? a === b : Number(a) === Number(b));

/*
 * EPP > Sales > Pricelist > Pricelist (old pricelist.php): a price company's pricelist as on a date (Company tab) and
 * the rate of each of the company's packs on it (Pricing tab, once saved). Opens on an empty form that adds one; the
 * picker / table view opens one. The changed rates are saved together with Save Rates.
 */
const EppPricelist = ({ entry }) => {
  const [data, setData] = useState(null); // getPricelist response | FAILED
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [edits, setEdits] = useState({}); // packId -> rate typed
  const [rateErrors, setRateErrors] = useState({});
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("company");
  const [busy, setBusy] = useState(""); // load | save | rates
  const [view, setView] = useState("form"); // form | table

  const show = (res, nextTab = null) => {
    setData((p) => ({ ...p, ...res, pricelist: res.pricelist || null, packs: res.packs || [] }));
    setForm(res.pricelist ? { compId: res.pricelist.compId, date: res.pricelist.date } : EMPTY);
    setErrors({});
    setEdits({});
    setRateErrors({});
    if (nextTab) setTab(nextTab);
  };

  useEffect(() => {
    let live = true;
    getPricelist()
      .then((res) => live && setData(ok(res, "Unable to load the pricelists.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the pricelists." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = useMemo(() => data?.list || [], [data]);
  const options = useMemo(() => list.map((r) => ({ value: r.id, label: labelOf(r) })), [list]);
  const tableRows = useMemo(() => lastChangedFirst(list.map((r) => ({ ...r, code: r.id }))), [list]);
  const record = data?.pricelist || null;
  const packs = useMemo(() => data?.packs || [], [data]);
  const editable = Boolean(data && data.canEdit && !data.failed);
  const [, dec] = data?.rateDigits || [12, 2];

  const changed = useMemo(
    () => packs.filter((p) => p.packId in edits && !sameRate(edits[p.packId], p.rate)),
    [packs, edits],
  );
  const dirty = changed.length > 0;

  // Asks before dropping rates typed but not saved.
  const canLeave = async () =>
    !dirty || confirmAction("Discard the rate changes?", `${changed.length} rate(s) not saved.`);

  const reset = () => {
    setForm(EMPTY);
    setErrors({});
    setEdits({});
    setRateErrors({});
    setSearch("");
    setTab("company");
    setData((p) => ({ ...p, pricelist: null, packs: [] }));
  };

  const open = async (id) => {
    if (busy || !(await canLeave())) return;
    setBusy("load");
    try {
      show(ok(await getPricelist(id), "Unable to load the pricelist."));
      setSearch("");
      setView("form");
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the pricelist." });
    } finally {
      setBusy("");
    }
  };

  const cancel = async () => {
    if (busy || !(await canLeave())) return;
    reset();
  };

  const toggleView = async () => {
    if (busy) return;
    if (view === "form" && !(await canLeave())) return;
    reset();
    setView(view === "table" ? "form" : "table");
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value ?? "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.compId) next.compId = "Please select the company.";
    if (!form.date) next.date = "Please select the pricelist date.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy("save");
    try {
      const res = await savePricelist(record?.id || "", form);
      const saved = ok(res, "Unable to save the pricelist.");
      notifySuccess(res.message);
      show(saved, record ? null : "pricing");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to save the pricelist." });
    } finally {
      setBusy("");
    }
  };

  const saveRates = async () => {
    if (busy || !editable || !record || !dirty) return;
    setBusy("rates");
    try {
      const res = await savePricelistRates(
        record.id,
        Object.fromEntries(changed.map((p) => [p.packId, edits[p.packId]])),
      );
      const saved = ok(res, "Unable to save the rates.");
      notifySuccess(res.message);
      show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setRateErrors(fe);
      handleError(error, { context: TITLE, fallback: "Unable to save the rates." });
    } finally {
      setBusy("");
    }
  };

  const setRate = (packId, raw) => {
    setEdits((p) => ({ ...p, [packId]: cleanRate(raw, dec) }));
    setRateErrors((p) => ({ ...p, [packId]: "" }));
  };

  if (data === null) return <SDLPageLoader />;

  const pageTitle = entry?.screen.name || TITLE;
  const disabled = !editable || Boolean(busy);
  const ratesLocked = Boolean(record && record.rates > 0);
  const q = search.trim().toLowerCase();
  // PrimeReact redraws a cell only when its row's data changes: the typed rate and its error go into the rows.
  const packRows = packs
    .filter((p) => !q || `${p.category} ${p.packCode} ${p.packName}`.toLowerCase().includes(q))
    .map((p) => {
      const input = p.packId in edits ? edits[p.packId] : p.rate;
      return { ...p, input, err: rateErrors[p.packId] || "", dirty: !sameRate(input, p.rate), busy: disabled };
    });

  const packColumns = [
    { header: "#", body: (_r, o) => o.rowIndex + 1, style: { width: "55px" }, className: "text-center" },
    {
      field: "category",
      header: "Category",
      sortable: true,
      style: { width: "200px" },
      body: (r) => r.category || "-",
    },
    { field: "packCode", header: "Pack Code", sortable: true, style: { width: "150px" } },
    { field: "packName", header: "Pack Name", sortable: true },
    {
      field: "input",
      header: "Rate",
      style: { width: "160px" },
      alignHeader: "right",
      body: (r) => (
        <>
          <input
            type="text"
            inputMode="decimal"
            className={`form-control form-control-sm text-end${r.err ? " is-invalid" : ""}${r.dirty ? " epp-prl-dirty" : ""}`}
            value={r.input}
            onChange={(event) => setRate(r.packId, event.target.value)}
            disabled={r.busy}
            aria-label={`Rate of ${r.packCode}`}
            autoComplete="off"
          />
          {r.err && <div className="invalid-feedback d-block">{r.err}</div>}
        </>
      ),
    },
  ];

  const companyTab = (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <VendorGrid
        fields={[
          ["compId", "Company", "select", data.companies || [], true, "col-lg-4 col-md-6", { disabled: ratesLocked }],
          ["date", "Pricelist Date", "date", null, true, "col-lg-3 col-md-6"],
        ]}
        values={form}
        setField={setField}
        errors={errors}
        disabled={disabled}
        idPrefix="epp-prl"
      />
      {ratesLocked && editable && (
        <div className="form-text">The company can&apos;t be changed once rates are saved for its packs.</div>
      )}
      <div className="epp-vnd-form-actions">
        {editable && (
          <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} disabled={Boolean(busy)}>
            {record ? "Update" : "Save"}
          </SaveButton>
        )}
        <CancelButton onClick={cancel} disabled={Boolean(busy)} />
      </div>
    </form>
  );

  const pricingTab = record && (
    <>
      <div className="epp-prl-bar">
        <span className="text-muted small">
          {record.company} as on {formatDashDate(record.date)}: {packs.filter((p) => p.rate !== "").length} of{" "}
          {packs.length} pack(s) priced
          {dirty && <b className="text-warning-emphasis"> · {changed.length} changed, not saved</b>}
        </span>
        <input
          type="search"
          className="form-control epp-prl-search"
          placeholder="Search category / pack"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search packs"
        />
      </div>
      <SDLDataTable
        data={packRows}
        columns={packColumns}
        dataKey="packId"
        rows={25}
        tableStyle={{ width: "100%", tableLayout: "fixed" }}
        emptyMessage={
          packs.length
            ? "No pack matches the search."
            : `${record.company} has no packs: its products are set up in Pricelist > Company.`
        }
      />
      {editable && packs.length > 0 && (
        <div className="epp-vnd-form-actions">
          <SaveButton onClick={saveRates} isSubmitting={busy === "rates"} disabled={Boolean(busy) || !dirty}>
            Save Rates
          </SaveButton>
          <CancelButton
            onClick={() => {
              setEdits({});
              setRateErrors({});
            }}
            disabled={Boolean(busy) || !dirty}
          >
            Undo Changes
          </CancelButton>
        </div>
      )}
    </>
  );

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle}>
        <div className="epp-mst-actions epp-ct-actions">
          <EppChangeLogButton
            screen="pricelist"
            code={record?.id || ""}
            title={record ? labelOf(record) : ""}
            disabled={data.failed}
          />
          <div className="epp-ct-picker">
            <SDLReactSelect
              value={record?.id || ""}
              options={options}
              onChange={(next) => next && (next !== record?.id || view === "table") && open(next)}
              placeholder={`Pricelists (${list.length})`}
              isClearable={false}
              isDisabled={Boolean(busy) || data.failed}
            />
          </div>
          <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={tableRows}
              columns={COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={(id) => open(id)}
              disabled={Boolean(busy)}
              view={!editable}
            />
          )}

          {view === "form" && (
            <>
              {record?.changedOn && (
                <div className="epp-ct-changed">
                  <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                  {record.changedBy && (
                    <>
                      {" "}
                      by <b>{record.changedBy}</b>
                    </>
                  )}
                </div>
              )}
              <EppTabs
                tabs={[
                  { key: "company", label: "Company" },
                  ...(record ? [{ key: "pricing", label: "Pricing", count: packs.length }] : []),
                ]}
                active={record ? tab : "company"}
                onChange={setTab}
              >
                {record && tab === "pricing" ? pricingTab : companyTab}
              </EppTabs>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppPricelist;
