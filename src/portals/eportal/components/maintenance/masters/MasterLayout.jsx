import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import "../../../assets/css/wideContentPages.css";

/*
 * Shared frame for the small Maintenance masters (Thumb Machine, Visitor, Standee Image):
 * page header + breadcrumb, search, "Add" button, the list, and an add / edit popup.
 */

/** Active / Closed status pill; "On board now" when it is showing today. */
export const StatusPill = ({ status, onBoard }) => (
  <span className="text-nowrap">
    <span className={`mst-pill ${status === "A" ? "is-on" : "is-off"}`}>
      {status === "A" ? "Active" : "Closed"}
    </span>
    {onBoard === "Y" && (
      <span className="mst-pill is-live ms-1" title="Showing on the reception board right now">
        <span className="mst-live-dot" /> Live
      </span>
    )}
  </span>
);

export const MasterPage = ({
  title,
  addLabel,
  onAdd,
  searchQuery,
  onSearch,
  searchPlaceholder,
  hint,
  data,
  columns,
  loading,
  emptyMessage,
}) => (
  <>
    <div className="page-header">
      <div className="page-title">
        <h4>{title}</h4>
      </div>
      <BreadcrumbNav
        items={[
          { text: "Home", link: "/eportal/dashboard" },
          { text: "Maintenance" },
          { text: title },
        ]}
      />
    </div>

    <div className="card eportal-wide-card">
      <div className="card-body">
        <div className="row g-2 mb-3 align-items-center">
          <div className="col-lg-4 col-md-6 col-12">
            <SDLSearch value={searchQuery} onChange={onSearch} placeholder={searchPlaceholder} />
          </div>
          <div className="col text-muted small d-none d-md-block">{hint}</div>
          <div className="col-auto ms-auto">
            <button type="button" className="btn btn-primary" onClick={onAdd}>
              <i className="ti ti-plus me-1" aria-hidden="true" />
              {addLabel}
            </button>
          </div>
        </div>

        <div className="company-policies-table">
          <SDLDataTable
            data={data}
            columns={columns}
            loading={loading}
            emptyMessage={loading ? " " : emptyMessage}
            className="company-policies-grid"
            tableStyle={{ width: "100%", tableLayout: "fixed" }}
            removableSort
            // 10 records per page, paging bar always shown (Visitor, Standee Image, Thumb Machine)
            paginator
            rows={10}
          />
        </div>
      </div>
    </div>
  </>
);

export const MasterModal = ({ title, onClose, onSave, saving, isEditing, size = "", children }) => (
  <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
    <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${size}`} role="document">
      <div className="modal-content">
        <div className="modal-header">
          <h5 className="modal-title fw-bold">{title}</h5>
          <button type="button" className="btn-close custom-btn-close p-0" onClick={onClose} disabled={saving} aria-label="Close">
            <i className="ti ti-x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-footer gap-2">
          <CancelButton onClick={onClose} disabled={saving} />
          <SaveButton onClick={onSave} isSubmitting={saving} isEditing={isEditing} />
        </div>
      </div>
    </div>
  </div>
);
