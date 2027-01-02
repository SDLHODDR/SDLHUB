import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { getAssetAddGrn, getAssetAddTask, saveAssetAdd, sendAssetAdd } from "../../../services/eppAssetAddService";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./asset.css";

const TITLE = "Add Asset";
const FAILED = { failed: true, list: [], grn: null, rows: [], actions: [], assets: [] };
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };
const right = { className: "text-end", alignHeader: "right" };
const money = (v) =>
  v === "" || v == null
    ? ""
    : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const choicesOf = (rows) => Object.fromEntries((rows || []).map((r) => [r.id, { action: r.action, target: r.target }]));

/* GRN No, dates, supplier, PO and invoice of the GRN, as the old page's top lines. */
const GrnInfo = ({ grn }) => (
  <div className="epp-aad-info">
    {[
      ["GRN No", grn.grn],
      ["GRN Date", grn.date],
      ["Supplier Name", grn.supplier],
      ["PO Number", grn.po],
      ["Voucher No", grn.invoiceNo],
      ["Date", grn.invoiceDate],
    ].map(([label, value]) => (
      <div key={label}>
        <span>{label}</span>
        <b>{value || "-"}</b>
      </div>
    ))}
  </div>
);

/*
 * EPP > Accounts > Asset > Add Asset (old asset_add.php): the assets of a GRN of item series AS, one row per unit.
 * From the "add_asset" task: each row is a New Asset, Merged with a New Asset (another row of the GRN), Merged with an
 * Existing Asset of the site, or Not an Asset Item; Save, then Send For Authorization ("add_asset_conf").
 * From "add_asset_conf": read-only, Authorize (the assets are made) / Reject (back to the maker).
 * From the menu: a GRN of the site picked from the list (one without rows yet gets them on picking); the same Save /
 * Send for users with the menu, and Send closes the GRN's add_asset task. Cancel undoes the unsaved choices (menu: and
 * empties the page).
 */
const EppAssetAdd = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getAssetAdd response | FAILED
  const [choice, setChoice] = useState({}); // row id -> { action, target }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | load | save | send
  const [view, setView] = useState("form"); // form | table (menu: the site's asset GRNs)
  const seq = useRef(0);

  const show = (next) => {
    setData((prev) => ({ ...next, list: next.list?.length || !prev ? next.list : prev.list }));
    setChoice(choicesOf(next.rows));
    setErrors({});
  };

  useEffect(() => {
    const mine = ++seq.current;
    (taskMode ? getAssetAddTask(task.id) : getAssetAddGrn())
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the assets.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the assets." });
        setData(FAILED);
      });
  }, [taskMode, task?.id]);

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return false;
      show(next);
      if (what !== "load") notifySuccess(res.message || "Saved.");
      return true;
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return false;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const rows = useMemo(() => data?.rows || [], [data]);
  const editable = Boolean(data?.canEdit);
  const dirty = rows.some(
    (r) => (choice[r.id]?.action || "") !== r.action || (choice[r.id]?.target || "") !== r.target,
  );
  const rowNo = useMemo(() => Object.fromEntries(rows.map((r, i) => [r.id, i + 1])), [rows]);
  const descrOf = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.descr])), [rows]);

  // The rows marked New Asset (now, before saving): what an M row may merge with.
  const newRows = rows
    .filter((r) => choice[r.id]?.action === "A")
    .map((r) => ({ value: r.id, label: `Row ${rowNo[r.id]} - ${r.descr}` }));
  // What merges into each new row, for its "+ n merged" note.
  const mergedInto = {};
  rows.forEach((r) => {
    const c = choice[r.id];
    if (c?.action === "M" && c.target) mergedInto[c.target] = [...(mergedInto[c.target] || []), r];
  });

  const setRow = (id, name, value) => {
    setChoice((p) => {
      const next = { ...p, [id]: { ...p[id], [name]: value || "" } };
      if (name === "action") next[id].target = "";
      // A row no longer a new asset: rows merged with it lose their target.
      if (name === "action" && p[id]?.action === "A" && value !== "A") {
        Object.keys(next).forEach((k) => {
          if (next[k].action === "M" && next[k].target === id) next[k] = { ...next[k], target: "" };
        });
      }
      return next;
    });
    setErrors((p) => ({ ...p, [`rows.${id}.action`]: "", [`rows.${id}.target`]: "" }));
  };

  const handleSave = () => {
    if (busy || !editable) return;
    const errs = {};
    rows.forEach((r) => {
      const c = choice[r.id] || {};
      if (!c.action) errs[`rows.${r.id}.action`] = "Please select what it is.";
      else if (c.action === "M" && !c.target)
        errs[`rows.${r.id}.target`] = newRows.length ? "Please select the new asset." : 'Mark a row "New Asset" first.';
      else if (c.action === "O" && !c.target) errs[`rows.${r.id}.target`] = "Please select the existing asset.";
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    run(
      "save",
      () =>
        saveAssetAdd(
          ref(),
          rows.map((r) => ({ id: r.id, ...choice[r.id] })),
        ),
      "Unable to save the assets.",
    );
  };

  const openGrn = (no) => {
    if (busy) return;
    run("load", () => getAssetAddGrn(no), "Unable to load the GRN.").then((done) => done && no && setView("form"));
  };

  const ref = () => (taskMode ? { task: task.id } : { grn: data.grn.grn });

  const handleCancel = () => {
    if (busy) return;
    if (taskMode) {
      setChoice(choicesOf(rows));
      setErrors({});
    } else run("load", () => getAssetAddGrn(""), "Unable to load the assets.");
  };

  const handleSend = async () => {
    if (busy || !data?.canSend || dirty) return;
    const yes = await confirmAction("Send For Authorization?", `GRN ${data.grn.grn}`, {
      confirmButtonClass: "btn btn-warning",
    });
    if (yes) run("send", () => sendAssetAdd(ref()), "Unable to send the assets.");
  };

  const err = (id, name) => errors[`rows.${id}.${name}`];

  const tableRows = rows.map((r) => ({
    ...r,
    no: rowNo[r.id],
    c: choice[r.id] || { action: "", target: "" },
    errA: err(r.id, "action"),
    errT: err(r.id, "target"),
    merged: mergedInto[r.id] || [],
    busy,
  }));

  const actionText = (a) => (data?.actions || []).find((o) => o.value === a)?.label || "";

  const columns = [
    { field: "no", header: "#", style: { width: "48px" }, className: "text-center", alignHeader: "center" },
    {
      field: "descr",
      header: "Item Description",
      body: (r) => (
        <>
          <div>{r.descr}</div>
          {r.c.action === "A" && r.merged.length > 0 && (
            <div className="epp-aad-sub">
              + {r.merged.map((m) => `Row ${m.no || rowNo[m.id]}`).join(", ")} merged in
            </div>
          )}
          {r.assetCode && <div className="epp-aad-sub">Asset {r.assetCode}</div>}
        </>
      ),
    },
    { field: "rate", header: "Rate", style: { width: "110px" }, ...right, body: (r) => money(r.rate) },
    { field: "tax", header: "Tax Amt", style: { width: "110px" }, ...right, body: (r) => money(r.tax) },
    { field: "net", header: "Net Amt", style: { width: "120px" }, ...right, body: (r) => money(r.net) },
    {
      field: "action",
      header: "Asset",
      style: { width: "230px" },
      body: (r) =>
        editable ? (
          <>
            <SDLReactSelect
              value={r.c.action}
              options={data.actions}
              onChange={(v) => setRow(r.id, "action", v)}
              hasError={Boolean(r.errA)}
              isClearable={false}
              isDisabled={Boolean(r.busy)}
            />
            {r.errA && <div className="invalid-feedback d-block">{r.errA}</div>}
          </>
        ) : (
          actionText(r.action) || <span className="text-muted">-</span>
        ),
    },
    {
      field: "target",
      header: "Merge With",
      style: { width: "280px" },
      body: (r) => {
        if (r.c.action !== "M" && r.c.action !== "O") return null;
        if (!editable)
          return r.action === "O" ? r.targetText : `Row ${rowNo[r.target] || "?"} - ${descrOf[r.target] || ""}`;
        return (
          <>
            <SDLReactSelect
              value={r.c.target}
              options={r.c.action === "M" ? newRows.filter((o) => o.value !== r.id) : data.assets}
              onChange={(v) => setRow(r.id, "target", v)}
              placeholder={r.c.action === "M" ? "New asset of this GRN" : "Existing asset"}
              hasError={Boolean(r.errT)}
              isDisabled={Boolean(r.busy)}
              maxShown={r.c.action === "O" ? 200 : 0}
            />
            {r.errT && <div className="invalid-feedback d-block">{r.errT}</div>}
          </>
        );
      },
    },
  ];

  if (!data) return <SDLPageLoader />;

  const grn = data.grn;
  const confTask = taskMode && task.group === "add_asset_conf";
  const grnList = lastChangedFirst((data.list || []).map((g) => ({ ...g, code: g.value })));
  const grnColumns = [
    { field: "code", header: "GRN No", style: { width: "14%" } },
    { field: "date", header: "GRN Date", style: { width: "11%" } },
    { field: "supplier", header: "Supplier" },
    { field: "po", header: "PO Number", style: { width: "14%" } },
    { field: "rows", header: "Rows", style: { width: "7%" }, className: "text-end", alignHeader: "right" },
    {
      field: "statusText",
      header: "Status",
      style: { width: "16%" },
      body: (g) => <Badge text={g.statusText} className={STATUS_BADGE[g.status] || "bg-light text-dark"} />,
    },
  ];
  const pageTitle = taskMode ? task.name || TITLE : entry?.screen?.name || TITLE;

  return (
    <>
      <EppPageHeader
        title={pageTitle}
        meta={
          data.statusText ? (
            <Badge text={data.statusText} className={STATUS_BADGE[data.status] || "bg-secondary"} />
          ) : null
        }
        note={
          taskMode && !confTask && task.status === "O" && !editable && data.status === "N"
            ? "This task isn't yours to work on."
            : ""
        }
      >
        {!taskMode && (
          <div className="epp-mst-actions epp-ct-actions">
            <div className="epp-ct-picker">
              <SDLReactSelect
                value={grn?.grn || ""}
                options={data.list}
                onChange={(v) => openGrn(v || "")}
                placeholder={`GRNs (${data.list.length})`}
                isDisabled={Boolean(busy) || data.failed}
              />
            </div>
            <EppViewToggle
              view={view}
              onToggle={() => {
                if (busy) return;
                if (grn) run("load", () => getAssetAddGrn(""), "Unable to load the assets.");
                setView(view === "table" ? "form" : "table");
              }}
              disabled={Boolean(busy) || data.failed}
            />
          </div>
        )}
      </EppPageHeader>

      {confTask && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            run("load", () => getAssetAddTask(task.id), "Unable to load the assets.");
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          {view === "table" && !taskMode ? (
            <>
              <EppRecordsTitle>GRNs ({grnList.length})</EppRecordsTitle>
              <EppRecordsTable
                rows={grnList}
                columns={grnColumns}
                openCode={grn?.grn ?? null}
                disabled={Boolean(busy)}
                changedWidth="150px"
                onOpen={(no) => openGrn(no)}
                monthBy="date"
                noun="GRN(s)"
              />
            </>
          ) : !grn ? (
            <div className="text-center text-muted py-5">
              {data.failed
                ? "Unable to load the assets. Please try again."
                : taskMode
                  ? "This task's GRN wasn't found."
                  : "Pick a GRN at the top right to add its assets."}
            </div>
          ) : (
            <>
              <GrnInfo grn={grn} />
              <SDLDataTable
                data={tableRows}
                columns={columns}
                dataKey="id"
                rows={50}
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage="This GRN has no asset rows."
              />
              {editable && rows.length > 0 && (
                <div className="epp-vnd-form-actions">
                  <SaveButton onClick={handleSave} isSubmitting={busy === "save"} disabled={Boolean(busy)} />
                  <CancelButton onClick={handleCancel} disabled={Boolean(busy)} />
                  <button
                    type="button"
                    className="btn btn-warning"
                    onClick={handleSend}
                    disabled={Boolean(busy) || !data.canSend || dirty}
                    title={dirty ? "Save first" : !data.canSend ? "Save every row first" : ""}
                  >
                    <i className="ti ti-send me-1" />
                    {busy === "send" ? "Sending..." : "Send For Authorization"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAssetAdd;
