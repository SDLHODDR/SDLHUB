import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getStandeeImages, saveStandeeImage, standeeImageUrl } from "../../../services/mastersService";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLSelect from "../../../../../shared/components/form/SDLSelect";
import ModalPortal from "../../../../../shared/components/ModalPortal";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { MasterModal, MasterPage, StatusPill } from "./MasterLayout";
import { cutToBytes, fieldErrors, showDate, toDate, toYmd } from "./masterUtils";

/*
 * Maintenance > Standee Image Master (EPT_STANDEE_IMG): images shown on the reception
 * standee / digital board for whole days, from the first to the last day, while Active.
 */

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const today = () => toYmd(new Date());
const EMPTY = { id: "", descr: "", fromDate: "", toDate: "", status: "A", version: "" };

/* Small preview; shows a placeholder when the file is not on this server. */
const Thumb = ({ id, version, alt, onOpen }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="mst-thumb mst-thumb-missing" title="Image file not found on this server">
        <i className="ti ti-photo-off" aria-hidden="true" />
      </span>
    );
  }
  return (
    <button
      type="button"
      className="mst-thumb-btn"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      title="View full size"
    >
      <img className="mst-thumb" src={standeeImageUrl(id, version)} alt={alt} loading="lazy" onError={() => setFailed(true)} />
    </button>
  );
};

/* The image full size on this page (Esc, ✕ or a click outside closes it); a new tab is still one click away. */
const ImagePreview = ({ row, onClose }) => {
  const url = standeeImageUrl(row.ID, row.CHG_ON || "");
  const name = row.DESCR || "Standee";

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block mst-preview"
        tabIndex="-1"
        role="dialog"
        aria-label={`Preview of ${name}`}
        style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title mst-preview-name" title={(row.FILE_PATH || "").split("/").pop()}>
                <i className="ti ti-photo me-1" aria-hidden="true" />
                {name}
              </h4>
              <button type="button" className="btn-close custom-btn-close p-0" onClick={onClose} aria-label="Close">
                <i className="ti ti-x" />
              </button>
            </div>
            <div className="modal-body mst-preview-body">
              <img src={url} alt={name} />
            </div>
            <div className="modal-footer gap-2">
              <a className="btn btn-outline-secondary" href={url} target="_blank" rel="noreferrer">
                <i className="ti ti-external-link me-1" aria-hidden="true" />
                Open in new tab
              </a>
              <CancelButton onClick={onClose}>Close</CancelButton>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

const StandeeImageMaster = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [viewing, setViewing] = useState(null); // row whose image is shown full size
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const fileInput = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getStandeeImages();
      setRows(res?.status && Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      notifyError(error?.message || "Unable to load the standee images.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect
  }, [load]);

  // Free the local preview URL when it is replaced or the popup closes.
  useEffect(() => () => preview && preview.startsWith("blob:") && URL.revokeObjectURL(preview), [preview]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        (r.DESCR || "").toLowerCase().includes(q) ||
        (r.FILE_PATH || "").toLowerCase().includes(q) ||
        showDate(r.FROM_DATE).toLowerCase().includes(q),
    );
  }, [rows, searchQuery]);

  const close = () => {
    setForm(null);
    setFile(null);
    setPreview("");
  };

  const openAdd = () => {
    setForm({ ...EMPTY, fromDate: today(), toDate: today() });
    setFile(null);
    setPreview("");
    setErrors({});
  };

  const openEdit = (row) => {
    setForm({
      id: String(row.ID),
      descr: row.DESCR || "",
      fromDate: row.FROM_DATE || "",
      toDate: row.TO_DATE || "",
      status: row.STATUS === "C" ? "C" : "A",
      version: row.CHG_ON || "",
    });
    setFile(null);
    setPreview(standeeImageUrl(row.ID, row.CHG_ON || ""));
    setErrors({});
  };

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const pickFile = (event) => {
    const f = event.target.files?.[0];
    event.target.value = "";
    if (!f) return;
    if (!TYPES.includes(f.type)) {
      setErrors((e) => ({ ...e, image: "Choose a JPG, PNG or WebP image." }));
      return;
    }
    if (f.size > MAX_BYTES) {
      setErrors((e) => ({ ...e, image: "The image can be at most 5 MB." }));
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setErrors((e) => ({ ...e, image: undefined }));
    if (!form.descr.trim()) {
      setField("descr", cutToBytes(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), 100));
    }
  };

  const validate = () => {
    const e = {};
    if (!form.id && !file) e.image = "Choose the standee image.";
    if (!form.descr.trim()) e.descr = "Enter a description.";
    if (!form.fromDate) e.fromDate = "Select the first day to show it.";
    if (!form.toDate) e.toDate = "Select the last day to show it.";
    else if (form.fromDate && form.toDate < form.fromDate) e.toDate = "Last day cannot be before the first day.";
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid();
      return;
    }
    const fd = new FormData();
    if (form.id) fd.append("id", form.id);
    fd.append("descr", form.descr.trim());
    fd.append("fromDate", form.fromDate);
    fd.append("toDate", form.toDate);
    fd.append("status", form.status);
    if (file) fd.append("image", file);

    setSaving(true);
    try {
      const res = await saveStandeeImage(fd);
      if (!res?.status) {
        notifyError(res?.message || "Unable to save the standee.");
        return;
      }
      notifySuccess(res.message);
      close();
      load();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid();
      } else {
        notifyError(error?.message || "Unable to save the standee.");
      }
    } finally {
      setSaving(false);
    }
  };

  const closePreview = useCallback(() => setViewing(null), []);

  const columns = [
    {
      header: "Image",
      style: { width: "110px" },
      body: (r) => (
        <Thumb key={`${r.ID}-${r.CHG_ON}`} id={r.ID} version={r.CHG_ON} alt={r.DESCR || "Standee"} onOpen={() => setViewing(r)} />
      ),
    },
    {
      field: "DESCR",
      header: "Description",
      sortable: true,
      style: { width: "34%", maxWidth: 0 },
      body: (r) => (
        <div className="text-truncate" title={r.FILE_PATH}>
          <span className="fw-semibold">{r.DESCR || "-"}</span>
          <div className="small text-muted text-truncate">{(r.FILE_PATH || "").split("/").pop()}</div>
        </div>
      ),
    },
    {
      field: "FROM_DATE",
      header: "Shown",
      sortable: true,
      style: { width: "24%" },
      body: (r) => (
        <span className="text-nowrap">
          {showDate(r.FROM_DATE)}
          {r.TO_DATE && r.TO_DATE !== r.FROM_DATE ? ` – ${showDate(r.TO_DATE)}` : ""}
        </span>
      ),
    },
    { field: "STATUS", header: "Status", sortable: true, style: { width: "15%" }, body: (r) => <StatusPill status={r.STATUS} onBoard={r.ON_BOARD} /> },
    {
      header: "Action",
      style: { width: "9%" },
      body: (r) => <SDLActionButtons row={r} align="start" actions={[{ key: "edit", label: "Edit standee", onClick: openEdit }]} />,
    },
  ];

  return (
    <>
      <MasterPage
        title="Standee Image Master"
        addLabel="Add Standee"
        onAdd={openAdd}
        searchQuery={searchQuery}
        onSearch={setSearchQuery}
        searchPlaceholder="Search standee images..."
        hint="Active images are shown on the reception board for whole days, from the first to the last day."
        data={filtered}
        columns={columns}
        loading={loading}
        emptyMessage={searchQuery ? "No standee images match your search." : "No standee images found."}
      />

      {viewing && <ImagePreview row={viewing} onClose={closePreview} />}

      {form && (
        <MasterModal
          title={form.id ? "Edit Standee Image" : "Add Standee Image"}
          onClose={close}
          onSave={save}
          saving={saving}
          isEditing={Boolean(form.id)}
          size="modal-lg"
        >
          <div className="row g-3">
            {/* Image */}
            <div className="col-md-5">
              <label className="form-label">
                Image {!form.id && <span className="text-danger">*</span>}
              </label>
              <div
                className={`mst-drop ${errors.image ? "is-invalid" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => !saving && fileInput.current?.click()}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInput.current?.click()}
              >
                {preview ? (
                  <img src={preview} alt="Standee preview" className="mst-drop-img" onError={() => setPreview("")} />
                ) : (
                  <div className="mst-drop-empty">
                    <i className="ti ti-photo-up" aria-hidden="true" />
                    <span>Click to choose an image</span>
                    <small>JPG, PNG or WebP, up to 5 MB</small>
                  </div>
                )}
              </div>
              <input ref={fileInput} type="file" accept=".jpg,.jpeg,.png,.webp" className="d-none" onChange={pickFile} />
              {errors.image ? (
                <div className="invalid-feedback d-block">{errors.image}</div>
              ) : (
                <small className="text-muted">
                  {form.id ? (file ? `New image: ${file.name}` : "Click the image to replace it.") : file ? file.name : "Portrait images suit the standee best."}
                </small>
              )}
            </div>

            {/* Details */}
            <div className="col-md-7">
              <div className="mb-3">
                <label className="form-label" htmlFor="si-descr">
                  Description <span className="text-danger">*</span>
                </label>
                <input
                  id="si-descr"
                  className={`form-control ${errors.descr ? "is-invalid" : ""}`}
                  value={form.descr}
                  onChange={(e) => setField("descr", cutToBytes(e.target.value, 100))}
                  disabled={saving}
                  placeholder="e.g. Founder's Day 2026"
                />
                {errors.descr && <div className="invalid-feedback">{errors.descr}</div>}
              </div>
              <div className="row g-3">
                <div className="col-sm-6">
                  <label className="form-label">
                    Show From <span className="text-danger">*</span>
                  </label>
                  <SDLCalendar
                    value={toDate(form.fromDate)}
                    onChange={(d) => setField("fromDate", toYmd(d))}
                    allowAllDates
                    showHolidays={false}
                    disabled={saving}
                    inputClassName={errors.fromDate ? "is-invalid p-invalid" : ""}
                  />
                  {errors.fromDate && <div className="invalid-feedback d-block">{errors.fromDate}</div>}
                </div>
                <div className="col-sm-6">
                  <label className="form-label">
                    Show Until <span className="text-danger">*</span>
                  </label>
                  <SDLCalendar
                    value={toDate(form.toDate)}
                    onChange={(d) => setField("toDate", toYmd(d))}
                    minDate={toDate(form.fromDate) || undefined}
                    allowAllDates
                    showHolidays={false}
                    disabled={saving}
                    inputClassName={errors.toDate ? "is-invalid p-invalid" : ""}
                  />
                  {errors.toDate && <div className="invalid-feedback d-block">{errors.toDate}</div>}
                </div>
                <div className="col-sm-6">
                  <label className="form-label">
                    Status <span className="text-danger">*</span>
                  </label>
                  <SDLSelect value={form.status} onChange={(e) => setField("status", e.target.value)} disabled={saving}>
                    <option value="A">Active</option>
                    <option value="C">Closed</option>
                  </SDLSelect>
                </div>
              </div>
            </div>
          </div>
        </MasterModal>
      )}
    </>
  );
};

export default StandeeImageMaster;
