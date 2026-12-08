import { useEffect, useRef, useState } from "react";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import {
  confirmAction,
  notifySuccess,
} from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  getOutwardReceipts,
  saveOutwardReceipts,
} from "../../services/eppOutwardService";
import {
  DateField,
  FieldLabel,
  SelectField,
} from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok, withValue } from "./outwardUtils";

const MAX_RECEIPT = 50;

const rangeErrors = (f) => {
  const e = {};
  if (!f.from) e.from = "Please select the from date.";
  if (!f.to) e.to = "Please select the to date.";
  if (f.from && f.to && f.to < f.from)
    e.to = "The to date can't be before the from date.";
  return e;
};

/*
 * Outward > Receipt tab (old "Receipt"): the couriers of a period (with a "Through"), without a
 * receipt number yet or, ticked, with one; set each one's delivery status and receipt number and
 * save the changed rows together.
 */
const OutwardReceipts = ({ options, onSaved }) => {
  const [filter, setFilter] = useState({
    from: options.today,
    to: options.today,
    thru: "",
    withReceipt: false,
  });
  const [errors, setErrors] = useState({});
  const [data, setData] = useState(null); // { rows }
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState({}); // id -> { dlvStatus, receiptNo }
  const [rowErrors, setRowErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const seq = useRef(0);

  const load = async (f) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(
        await getOutwardReceipts(f.from, f.to, f.thru, f.withReceipt),
        "Unable to load the receipts.",
      );
      if (mine !== seq.current) return;
      setData(res);
      setEdits({});
      setRowErrors({});
    } catch (error) {
      if (mine !== seq.current) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else
        handleError(error, {
          context: "Outward receipts",
          fallback: "Unable to load the receipts.",
        });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    getOutwardReceipts(options.today, options.today, "", false)
      .then((res) => {
        if (active) setData(ok(res, "Unable to load the receipts."));
      })
      .catch((error) => {
        if (active && !error?.cancelled)
          handleError(error, {
            context: "Outward receipts",
            fallback: "Unable to load the receipts.",
          });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [options.today]);

  const rows = data?.rows || [];
  const valueOf = (r) =>
    edits[r.id] || { dlvStatus: r.dlvStatus || "P", receiptNo: r.receiptNo };
  const changed = rows.filter((r) => {
    const e = edits[r.id];
    return (
      e &&
      (e.dlvStatus !== (r.dlvStatus || "P") ||
        e.receiptNo.trim().toUpperCase() !== r.receiptNo)
    );
  });

  const setFilterField = async (name, value) => {
    if (changed.length) {
      const yes = await confirmAction(
        "Discard the changes not saved?",
        `${changed.length} row(s) have changes.`,
      );
      if (!yes) return;
    }
    const next = { ...filter, [name]: value };
    setFilter(next);
    const e = rangeErrors(next);
    setErrors(e);
    if (!Object.keys(e).length) load(next);
  };

  const setRow = (r, name, value) => {
    setEdits((prev) => ({ ...prev, [r.id]: { ...valueOf(r), [name]: value } }));
    setRowErrors((prev) => ({ ...prev, [`${r.id}.${name}`]: "" }));
  };

  const handleSave = async () => {
    if (!changed.length) return;
    setSaving(true);
    try {
      const res = await saveOutwardReceipts(
        changed.map((r) => ({
          id: r.id,
          dlvStatus: edits[r.id].dlvStatus,
          receiptNo: edits[r.id].receiptNo,
        })),
      );
      const saved = ok(res, "Unable to save the receipts.");
      notifySuccess(res.message);
      onSaved?.(saved.rows);
      load(filter);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setRowErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else
        handleError(error, {
          context: "Save receipts",
          fallback: "Unable to save the receipts.",
        });
    } finally {
      setSaving(false);
    }
  };

  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      !q ||
      [
        showDate(r.date),
        r.docRef,
        r.mode,
        r.thru,
        r.fromEmp,
        r.fromName,
        r.to,
        r.place,
        r.subject,
        r.receiptNo,
      ].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
  );
  const busy = loading || saving;

  const columns = [
    {
      field: "date",
      header: "Date",
      sortable: true,
      style: { width: "8%" },
      className: "text-nowrap",
      body: (r) => showDate(r.date),
    },
    { field: "docRef", header: "Reference No", style: { width: "11%" } },
    { field: "mode", header: "Mode", sortable: true, style: { width: "7%" } },
    {
      field: "thru",
      header: "Through",
      sortable: true,
      style: { width: "7%" },
    },
    {
      field: "fromName",
      header: "From",
      sortable: true,
      style: { width: "11%" },
      body: (r) => r.fromName || r.fromEmp,
    },
    {
      field: "to",
      header: "To",
      sortable: true,
      style: { width: "12%" },
      className: "fw-semibold",
    },
    { field: "place", header: "Place", sortable: true, style: { width: "8%" } },
    { field: "subject", header: "Subject", style: { width: "14%" } },
    {
      key: "dlv",
      header: "Delivery Status",
      style: { width: "10%" },
      body: (r) => (
        <select
          className="form-select form-select-sm"
          value={valueOf(r).dlvStatus}
          onChange={(e) => setRow(r, "dlvStatus", e.target.value)}
          disabled={busy}
          aria-label={`Delivery status of the outward to ${r.to}`}
        >
          {options.statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: "rcpt",
      header: "Receipt",
      style: { width: "12%" },
      body: (r) => {
        const err = rowErrors[`${r.id}.receiptNo`];
        return (
          <>
            <input
              type="text"
              className={`form-control form-control-sm epp-out-upper${err ? " is-invalid" : ""}`}
              value={valueOf(r).receiptNo}
              maxLength={MAX_RECEIPT}
              onChange={(e) => setRow(r, "receiptNo", e.target.value)}
              disabled={busy}
              aria-label={`Receipt of the outward to ${r.to}`}
              autoComplete="off"
            />
            {err && <div className="invalid-feedback d-block">{err}</div>}
          </>
        );
      },
    },
  ];

  return (
    <div ref={boxRef}>
      <div className="epp-out-list-head">
        <div className="epp-out-range">
          <div className="epp-out-range-field">
            <DateField
              label="From Date"
              required
              value={filter.from}
              maxDate={options.today}
              onChange={(v) => setFilterField("from", v)}
              error={errors.from}
              disabled={busy}
            />
          </div>
          <div className="epp-out-range-field">
            <DateField
              label="To Date"
              required
              value={filter.to}
              maxDate={options.today}
              onChange={(v) => setFilterField("to", v)}
              error={errors.to}
              disabled={busy}
            />
          </div>
          <div className="epp-out-range-field">
            <SelectField
              label="Through"
              value={filter.thru}
              options={withValue(options.thrus, filter.thru)}
              onChange={(v) => setFilterField("thru", v)}
              error={errors.thru}
              disabled={busy}
              placeholder="All"
              clearable
            />
          </div>
          <div className="epp-out-check">
            <FieldLabel label="Receipt Entered" />
            <div className="form-check form-switch">
              <input
                id="epp-out-with-receipt"
                type="checkbox"
                className="form-check-input"
                checked={filter.withReceipt}
                onChange={(e) =>
                  setFilterField("withReceipt", e.target.checked)
                }
                disabled={busy}
              />
              <label
                className="form-check-label"
                htmlFor="epp-out-with-receipt"
              >
                {filter.withReceipt ? "Yes" : "No"}
              </label>
            </div>
          </div>
        </div>
        <SDLSearch
          value={search}
          onChange={setSearch}
          placeholder="Search outwards..."
          className="mb-0"
        />
      </div>
      {data && (
        <div className="epp-out-count">
          <b>{rows.length}</b> courier(s){" "}
          {filter.withReceipt ? "with" : "without"} a receipt
          {q && ` · ${shown.length} match the search`}
          {changed.length > 0 && (
            <span className="epp-out-dirty">
              {" "}
              · {changed.length} changed, not saved
            </span>
          )}
        </div>
      )}
      <SDLDataTable
        data={loading ? [] : shown}
        columns={columns}
        dataKey="id"
        loading={loading}
        rows={25}
        removableSort
        tableStyle={{ minWidth: "1300px", tableLayout: "fixed" }}
        className="epp-out-dt"
        emptyMessage={
          loading
            ? "Loading..."
            : rows.length
              ? "No outward matches the search."
              : "Data not found."
        }
      />
      {rows.length > 0 && (
        <div className="epp-out-btns">
          <SaveButton
            onClick={handleSave}
            isSubmitting={saving}
            disabled={loading || !changed.length}
          />
        </div>
      )}
    </div>
  );
};

export default OutwardReceipts;
