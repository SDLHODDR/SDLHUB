import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import {
  confirmAction,
  notifySuccess,
} from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import {
  getFileBinTransfer,
  transferFileBin,
} from "../../services/eppFileBinService";
import { SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppFileBin.css";

/*
 * EPP > Admin > Transaction > Bin-Bin Transfer (old file_bin_transfer.php). Choose the bin to
 * move from: the file volumes now in it are listed; tick the ones to move, choose the bin to
 * move to and Transfer. Required fields have a red *, errors show under the field.
 */
const EppFileBinTransfer = ({ entry }) => {
  const [data, setData] = useState(null); // { fromBins, toBins, bin, rows } | { failed }
  const [binFrom, setBinFrom] = useState("");
  const [binTo, setBinTo] = useState("");
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getFileBinTransfer()
      .then((res) => {
        if (active) setData(ok(res, "Unable to load the bins."));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, {
          context: "Bin-Bin Transfer",
          fallback: "Unable to load the bins.",
        });
        setData({ failed: true, fromBins: [], toBins: [], rows: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const chooseFrom = async (bin) => {
    setBinFrom(bin);
    setSelected([]);
    setSearch("");
    setErrors((p) => ({
      ...p,
      binFrom: "",
      ids: "",
      binTo:
        binTo && binTo === bin ? "Please select a different bin." : p.binTo,
    }));
    const mine = ++seq.current;
    if (!bin) {
      setData((prev) => ({ ...prev, bin: "", rows: [] }));
      return;
    }
    setLoading(true);
    try {
      const res = ok(
        await getFileBinTransfer(bin),
        "Unable to load the files of the bin.",
      );
      if (mine === seq.current) setData(res);
    } catch (error) {
      if (mine === seq.current)
        handleError(error, {
          context: "Bin files",
          fallback: "Unable to load the files of the bin.",
        });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const handleTransfer = async () => {
    const next = {};
    if (!binFrom) next.binFrom = "Please select the bin to move from.";
    if (!binTo) next.binTo = "Please select the bin to move to.";
    else if (binTo === binFrom) next.binTo = "Please select a different bin.";
    if (!next.binFrom && !selected.length)
      next.ids = "Please tick the files to move.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    const yes = await confirmAction(
      `Move ${selected.length} file(s) to ${binTo}?`,
      `From ${binFrom}.`,
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await transferFileBin(
        binFrom,
        binTo,
        selected.map((r) => r.id),
      );
      const saved = ok(res, "Unable to move the files.");
      notifySuccess(res.message);
      setData(saved);
      setSelected([]);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else
        handleError(error, {
          context: "Bin-Bin Transfer",
          fallback: "Unable to move the files.",
        });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "Bin-Bin Transfer";
  if (data === null) return <SDLPageLoader />;

  const fromOptions = data.fromBins.map((b) => ({
    value: b.value,
    label: `${b.label} (${b.count})`,
  }));
  const toOptions = data.toBins.filter((b) => b.value !== binFrom);
  const rows = data.bin === binFrom ? data.rows : [];
  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      !q ||
      [r.fileName, r.fileNo, r.empCode, r.empName].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
  );
  const busy = loading || saving || data.failed;

  const columns = [
    {
      selectionMode: "multiple",
      headerStyle: { width: "3rem" },
      style: { width: "3rem" },
    },
    {
      field: "fileName",
      header: "File Name",
      sortable: true,
      className: "fw-semibold",
    },
    {
      field: "fileNo",
      header: "Associate File No",
      sortable: true,
      style: { width: "14%" },
      className: "text-center",
    },
    {
      field: "openDate",
      header: "Open Date",
      sortable: true,
      style: { width: "11%" },
      className: "text-nowrap",
      body: (r) => showDate(r.openDate),
    },
    {
      field: "closeDate",
      header: "Close Date",
      sortable: true,
      style: { width: "11%" },
      className: "text-nowrap",
      body: (r) => showDate(r.closeDate),
    },
    {
      field: "retDate",
      header: "Retention Date",
      sortable: true,
      style: { width: "11%" },
      className: "text-nowrap",
      body: (r) => showDate(r.retDate),
    },
    {
      field: "empName",
      header: "Owner Name",
      sortable: true,
      style: { width: "18%" },
      body: (r) => (
        <span>
          {r.empName || r.empCode}
          {r.empName && <span className="text-muted ms-1">({r.empCode})</span>}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Admin" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body" ref={boxRef}>
          <div className="row g-3 align-items-end">
            <div className="col-xl-4 col-md-6">
              <SelectField
                label="BIN From"
                required
                value={binFrom}
                options={fromOptions}
                onChange={chooseFrom}
                error={errors.binFrom}
                disabled={busy}
                placeholder="Select bin"
              />
            </div>
            <div className="col-xl-4 col-md-6">
              <SelectField
                label="BIN To"
                required
                value={binTo}
                options={toOptions}
                onChange={(v) => {
                  setBinTo(v);
                  setErrors((p) => ({ ...p, binTo: "" }));
                }}
                error={errors.binTo}
                disabled={busy}
                placeholder="Select bin"
              />
            </div>
            <div className="col-xl-4">
              {binFrom && (
                <SDLSearch
                  value={search}
                  onChange={setSearch}
                  placeholder="Search files..."
                  className="mb-0"
                />
              )}
            </div>
          </div>

          <div className="epp-fbn-count">
            {binFrom ? (
              <>
                <b>{rows.length}</b> file(s) in {binFrom}
                {selected.length > 0 && (
                  <span className="epp-fbn-sel">
                    {" "}
                    · {selected.length} ticked
                  </span>
                )}
                {q && ` · ${shown.length} match the search`}
              </>
            ) : (
              "Choose the bin to move files from."
            )}
          </div>
          <div className={errors.ids ? "is-invalid" : ""}>
            <SDLDataTable
              data={loading ? [] : shown}
              columns={columns}
              dataKey="id"
              loading={loading}
              rows={25}
              removableSort
              selectionMode="checkbox"
              selection={selected}
              onSelectionChange={(e) => {
                setSelected(e.value);
                setErrors((p) => ({ ...p, ids: "" }));
              }}
              tableStyle={{ minWidth: "1000px" }}
              className="epp-fbn-dt"
              emptyMessage={
                loading
                  ? "Loading..."
                  : binFrom
                    ? rows.length
                      ? "No file matches the search."
                      : "Data not found."
                    : "No bin chosen."
              }
            />
          </div>
          {errors.ids && (
            <div className="invalid-feedback d-block">{errors.ids}</div>
          )}

          {rows.length > 0 && (
            <div className="epp-fbn-btns">
              <SaveButton
                onClick={handleTransfer}
                isSubmitting={saving}
                disabled={loading || data.failed}
              >
                Transfer
              </SaveButton>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppFileBinTransfer;
