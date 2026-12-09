import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import { confirmAction, notifySuccess, notifyWarning } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { isoToDate, toISODate } from "../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getFileBinLocation, saveFileBinLocation } from "../../services/eppFileBinLocService";
import { fieldErrors } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppFileBin.css";

/*
 * EPP > Admin > File Label > File Bin Location (old file_bin_location.php). The EPP site's bins
 * that hold files but have no location yet are listed; give the ones you know a from date and the
 * location they are kept in (choosing a location fills in today), then Transfer. Rows left empty
 * are skipped; a row's error shows under it.
 */
const EppFileBinLocation = ({ entry }) => {
  const [data, setData] = useState(null); // { bins, locations } | { failed }
  const [values, setValues] = useState({}); // bin -> { fromDate, location }
  const [errors, setErrors] = useState({}); // bin -> message
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    getFileBinLocation()
      .then((res) => {
        if (active) setData(ok(res, "Unable to load the bins."));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "File Bin Location", fallback: "Unable to load the bins." });
        setData({ failed: true, bins: [], locations: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const setRow = (bin, name, value) => {
    setValues((prev) => {
      const row = { fromDate: "", location: "", ...prev[bin], [name]: value };
      // A location chosen without a date: from today.
      if (name === "location" && value && !row.fromDate) row.fromDate = toISODate(new Date());
      return { ...prev, [bin]: row };
    });
    setErrors((prev) => ({ ...prev, [bin]: "" }));
  };

  const filled = Object.entries(values)
    .filter(([, v]) => v.fromDate || v.location)
    .map(([bin, v]) => ({ bin, fromDate: v.fromDate, location: v.location }));

  const handleSave = async () => {
    const next = {};
    filled.forEach((r) => {
      if (!r.fromDate) next[r.bin] = "Please enter the from date.";
      else if (!r.location) next[r.bin] = "Please select the location.";
      else if (r.location === r.bin) next[r.bin] = "A bin can't be kept in itself.";
    });
    setErrors(next);
    if (!filled.length) {
      notifyWarning("Please give at least one bin a from date and location.");
      return;
    }
    if (Object.keys(next).length) return;
    const yes = await confirmAction(
      `Save the location of ${filled.length} bin(s)?`,
      filled.map((r) => r.bin).join(", "),
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await saveFileBinLocation(filled);
      const saved = ok(res, "Unable to save the bin locations.");
      notifySuccess(res.message);
      setData(saved);
      setValues({});
      setErrors({});
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: "File Bin Location", fallback: "Unable to save the bin locations." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "File Bin Location";
  if (data === null) return <SDLPageLoader />;

  const bins = data.bins || [];
  const q = search.trim().toLowerCase();
  const busy = saving || data.failed;
  const shown = bins
    // The row's own date / location / error go into its data: the table only redraws rows whose data changed.
    .map((b, i) => ({
      ...b,
      no: i + 1,
      fromDate: values[b.bin]?.fromDate || "",
      location: values[b.bin]?.location || "",
      error: errors[b.bin] || "",
      busy,
    }))
    .filter((b) => !q || b.bin.toLowerCase().includes(q) || b.location.toLowerCase().includes(q));

  const columns = [
    { field: "no", header: "No", style: { width: "70px" }, className: "text-center" },
    { field: "bin", header: "Bin No", sortable: true, className: "fw-semibold", style: { width: "24%" } },
    { field: "count", header: "Files", sortable: true, style: { width: "90px" }, className: "text-center" },
    {
      header: "From Date",
      style: { width: "22%" },
      body: (b) => (
        <SDLCalendar
          value={isoToDate(b.fromDate)}
          onChange={(date) => setRow(b.bin, "fromDate", date ? toISODate(date) : "")}
          maxDate={new Date()}
          allowAllDates
          showHolidays={false}
          disabled={b.busy}
          inputClassName={b.error ? "is-invalid" : ""}
        />
      ),
    },
    {
      header: "To Location",
      body: (b) => (
        <div>
          <SDLReactSelect
            value={b.location}
            options={data.locations.filter((l) => l.value !== b.bin)}
            onChange={(next) => setRow(b.bin, "location", next || "")}
            placeholder="Select location"
            isDisabled={b.busy}
            hasError={Boolean(b.error)}
          />
          {b.error && <div className="invalid-feedback d-block">{b.error}</div>}
        </div>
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
            { text: entry?.menu.name || "File Label" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-fcl-bar mt-0">
            <div className="epp-fbn-count m-0">
              <b>{bins.length}</b> bin(s) holding files have no location yet
              {filled.length > 0 && <span className="epp-fbn-sel"> · {filled.length} filled in</span>}
              {q && ` · ${shown.length} match the search`}
            </div>
            {bins.length > 0 && (
              <div className="epp-fcl-search">
                <SDLSearch value={search} onChange={setSearch} placeholder="Search bins..." className="mb-0" />
              </div>
            )}
          </div>

          <SDLDataTable
            data={shown}
            columns={columns}
            dataKey="bin"
            rows={25}
            removableSort
            tableStyle={{ minWidth: "850px" }}
            className="epp-fbn-dt epp-fbl-dt"
            emptyMessage={bins.length ? "No bin matches the search." : "Data not found."}
          />

          {bins.length > 0 && (
            <div className="epp-fbn-btns">
              <SaveButton onClick={handleSave} isSubmitting={saving} disabled={data.failed}>
                Transfer
              </SaveButton>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppFileBinLocation;
