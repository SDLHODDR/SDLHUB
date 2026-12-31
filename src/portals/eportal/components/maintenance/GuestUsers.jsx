import { useCallback, useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import ModalPortal from "../../../../shared/components/ModalPortal";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import SDLActionButtons from "../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import {
  handleError,
  apiError,
} from "../../../../shared/services/errorHandler";
import {
  confirmAction,
  notifySuccess,
} from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  isoToDate,
  toDMYDate,
  toISODate,
} from "../../../../shared/utils/formatUtils";
import {
  getGuests,
  saveGuest,
  resetGuestPassword,
} from "../../services/guestService";
import "../../assets/css/wideContentPages.css";
import "../../assets/css/guestUsers.css";

/*
 * Maintenance > Guest Users (IT): ePortal logins for people outside the company, for example an
 * outside IT vendor. A guest sees only My Activities > Helpdesk and Daily Timesheet; a desk can
 * assign tickets to them once they are added to it in Helpdesk Setup. A guest is never deleted:
 * Disabled (or past the last day) they can no longer log in.
 * Backend: api/eportal/guest/, api/config/guest.php.
 */

const STATUS_OPTIONS = [
  { value: "A", label: "Active" },
  { value: "I", label: "Disabled (cannot log in)" },
];

const STATE_BADGE = {
  active: { text: "Active", className: "badge-success" },
  upcoming: { text: "Not yet active", className: "badge-info" },
  expired: { text: "Expired", className: "bg-secondary" },
  disabled: { text: "Disabled", className: "badge-danger" },
};

const NAME_MAX = 100;
const PURPOSE_MAX = 500;

const addDaysISO = (iso, days) => {
  const d = isoToDate(iso);
  if (!d) return "";
  d.setDate(d.getDate() + days);
  return toISODate(d);
};

/* The login code and temporary password, shown once after a new guest or a reset. */
const LoginDetails = ({ details, onClose }) => {
  const [copied, setCopied] = useState(false);
  const text = `Login ID: ${details.code}\nPassword: ${details.password}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        role="dialog"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      >
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">Login Details: {details.name}</h4>
              <button
                type="button"
                className="btn-close custom-btn-close p-0"
                onClick={onClose}
                aria-label="Close"
              >
                <i className="ti ti-x" />
              </button>
            </div>
            <div className="modal-body">
              <dl className="gu-login">
                <dt>Login ID</dt>
                <dd>{details.code}</dd>
                <dt>Password</dt>
                <dd>{details.password}</dd>
              </dl>
              <p className="gu-note mb-0">
                <i className="ti ti-alert-triangle me-1" aria-hidden="true" />
                The password is shown only now. Give it to the guest and ask
                them to change it after their first login (Profile menu &gt;
                Change Password).
              </p>
            </div>
            <div className="modal-footer gap-2">
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={copy}
              >
                <i
                  className={`ti ${copied ? "ti-check" : "ti-copy"} me-1`}
                  aria-hidden="true"
                />
                {copied ? "Copied" : "Copy"}
              </button>
              <CancelButton onClick={onClose}>Close</CancelButton>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

const GuestModal = ({ guest, lists, onClose, onSaved }) => {
  const isEdit = Boolean(guest?.code);
  const [form, setForm] = useState({
    name: guest?.name || "",
    organisation: guest?.organisation || "",
    mobile: guest?.mobile || "",
    email: guest?.email || "",
    deptCode: guest?.deptCode || "",
    sponsorCode: guest?.sponsorCode || "",
    purpose: guest?.purpose || "",
    validFrom: guest?.validFrom || lists.today,
    validTo: guest?.validTo || addDaysISO(lists.today, 29),
    status: guest?.status || "A",
    // A new guest: the only profile when there is one, else IT chooses.
    profileId:
      guest?.profileId ||
      (!guest?.code && lists.profiles.length === 1 ? lists.profiles[0].value : ""),
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // A sponsor who has left still shows by name on an old guest.
  const sponsors = useMemo(() => {
    if (
      guest?.sponsorCode &&
      !lists.sponsors.some((s) => s.value === guest.sponsorCode)
    ) {
      return [
        { value: guest.sponsorCode, label: guest.sponsor || guest.sponsorCode },
        ...lists.sponsors,
      ];
    }
    return lists.sponsors;
  }, [guest, lists.sponsors]);

  const chosenProfile = lists.profiles.find((p) => p.value === form.profileId);

  const setField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  };

  const lastDayLimit = form.validFrom
    ? addDaysISO(form.validFrom, lists.maxDays - 1)
    : "";

  const save = async (event) => {
    event?.preventDefault();
    if (saving) return;
    const found = {};
    if (!form.name.trim()) found.name = "Please enter the guest's name.";
    if (!form.organisation.trim())
      found.organisation = "Please enter the company the guest works for.";
    if (form.mobile && !/^[6-9]\d{9}$/.test(form.mobile.replace(/\D/g, "")))
      found.mobile = "Please enter a 10-digit mobile number.";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      found.email = "Please enter a valid email address.";
    if (!form.deptCode) found.deptCode = "Please select the department.";
    if (!form.sponsorCode)
      found.sponsorCode = "Please select the employee the guest works with.";
    if (!form.purpose.trim())
      found.purpose = "Please enter why the guest needs a login.";
    if (!chosenProfile) found.profileId = "Please select what the guest can open.";
    else if (!chosenProfile.pages.length)
      found.profileId =
        "This profile has no pages a guest can open. Please choose another.";
    if (!form.validFrom) found.validFrom = "Please select the first day.";
    if (!form.validTo) found.validTo = "Please select the last day.";
    else if (form.validFrom && form.validTo < form.validFrom)
      found.validTo = "The last day must be on or after the first day.";
    else if (lastDayLimit && form.validTo > lastDayLimit)
      found.validTo = `A guest login can be valid for at most ${lists.maxDays} days at a time.`;
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstInvalid();
      return;
    }
    try {
      setSaving(true);
      const res = await saveGuest({ code: guest?.code || "", ...form });
      if (!res?.status) {
        if (res?.errors) setErrors(res.errors);
        throw apiError(res, "Unable to save the guest.");
      }
      // A new guest: the login details window says it (a popup would cover the password).
      if (!res.data?.password) notifySuccess(res.message || "Saved.");
      onSaved?.(
        res.data?.password
          ? {
              code: res.data.code,
              password: res.data.password,
              name: form.name.trim(),
            }
          : null,
      );
    } catch (error) {
      const fieldErrors = error?.data?.errors;
      if (fieldErrors && typeof fieldErrors === "object") {
        setErrors((current) => ({ ...current, ...fieldErrors }));
        focusFirstInvalid();
      }
      handleError(error, {
        context: "Save guest user",
        fallback: "Unable to save the guest.",
      });
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (name) =>
    errors[name] && (
      <div className="invalid-feedback d-block">{errors[name]}</div>
    );
  const required = <span className="text-danger">*</span>;
  const inputClass = (name) => `form-control${errors[name] ? " is-invalid" : ""}`;

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        role="dialog"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      >
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">
                {isEdit ? `Guest: ${guest.name} (${guest.code})` : "Add Guest"}
              </h4>
              <button
                type="button"
                className="btn-close custom-btn-close p-0"
                onClick={onClose}
                aria-label="Close"
                disabled={saving}
              >
                <i className="ti ti-x" />
              </button>
            </div>
            <form onSubmit={save} noValidate className="gu-form">
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="guName">
                      Name {required}
                    </label>
                    <input
                      id="guName"
                      className={inputClass("name")}
                      value={form.name}
                      maxLength={NAME_MAX}
                      onChange={(e) => setField("name", e.target.value)}
                    />
                    {fieldError("name")}
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="guOrg">
                      Company {required}
                    </label>
                    <input
                      id="guOrg"
                      className={inputClass("organisation")}
                      value={form.organisation}
                      maxLength={NAME_MAX}
                      placeholder="e.g. the vendor's company"
                      onChange={(e) => setField("organisation", e.target.value)}
                    />
                    {fieldError("organisation")}
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="guMobile">
                      Mobile
                    </label>
                    <input
                      id="guMobile"
                      className={inputClass("mobile")}
                      type="tel"
                      value={form.mobile}
                      maxLength={10}
                      onChange={(e) =>
                        setField("mobile", e.target.value.replace(/\D/g, ""))
                      }
                    />
                    {fieldError("mobile")}
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="guEmail">
                      Email
                    </label>
                    <input
                      id="guEmail"
                      type="email"
                      className={inputClass("email")}
                      value={form.email}
                      maxLength={75}
                      onChange={(e) => setField("email", e.target.value)}
                    />
                    {fieldError("email")}
                    {!errors.email && (
                      <small className="d-block mt-1 text-muted">
                        Helpdesk mails go here
                      </small>
                    )}
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">Department {required}</label>
                    <SDLReactSelect
                      value={form.deptCode}
                      options={lists.departments}
                      onChange={(v) => setField("deptCode", v)}
                      placeholder="Select the department"
                      hasError={Boolean(errors.deptCode)}
                    />
                    {fieldError("deptCode")}
                    {!errors.deptCode && (
                      <small className="d-block mt-1 text-muted">
                        Daily Timesheet managers are picked from it
                      </small>
                    )}
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">Works With {required}</label>
                    <SDLReactSelect
                      value={form.sponsorCode}
                      options={sponsors}
                      onChange={(v) => setField("sponsorCode", v)}
                      placeholder="Search by name"
                      hasError={Boolean(errors.sponsorCode)}
                      maxShown={200}
                    />
                    {fieldError("sponsorCode")}
                    {!errors.sponsorCode && (
                      <small className="d-block mt-1 text-muted">
                        The employee who asked for the login: default
                        timesheet manager; their holidays apply
                      </small>
                    )}
                  </div>
                  <div className="col-md-4">
                    <label className="form-label">First Day {required}</label>
                    <SDLCalendar
                      name="guFrom"
                      value={form.validFrom ? isoToDate(form.validFrom) : null}
                      onChange={(d) => setField("validFrom", toISODate(d) || "")}
                      minDate={isEdit ? undefined : isoToDate(lists.today)}
                      allowAllDates
                      showHolidays={false}
                    />
                    {fieldError("validFrom")}
                  </div>
                  <div className="col-md-4">
                    <label className="form-label">Last Day {required}</label>
                    <SDLCalendar
                      name="guTo"
                      value={form.validTo ? isoToDate(form.validTo) : null}
                      onChange={(d) => setField("validTo", toISODate(d) || "")}
                      minDate={isoToDate(form.validFrom || lists.today)}
                      maxDate={lastDayLimit ? isoToDate(lastDayLimit) : undefined}
                      allowAllDates
                      showHolidays={false}
                    />
                    {fieldError("validTo")}
                    {!errors.validTo && (
                      <small className="d-block mt-1 text-muted">
                        At most {lists.maxDays} days; extend it later
                      </small>
                    )}
                  </div>
                  {isEdit && (
                    <div className="col-md-4">
                      <label className="form-label">Status {required}</label>
                      <SDLReactSelect
                        value={form.status}
                        options={STATUS_OPTIONS}
                        onChange={(v) => setField("status", v)}
                        hasError={Boolean(errors.status)}
                      />
                      {fieldError("status")}
                    </div>
                  )}
                  <div className="col-12">
                    <label className="form-label">Pages {required}</label>
                    <SDLReactSelect
                      value={form.profileId}
                      options={lists.profiles}
                      onChange={(v) => setField("profileId", v)}
                      placeholder="Select a guest profile"
                      hasError={Boolean(errors.profileId)}
                    />
                    {fieldError("profileId")}
                    {!errors.profileId && (
                      <small className="d-block mt-1 text-muted gu-pages">
                        {chosenProfile
                          ? chosenProfile.pages.length
                            ? `Opens: ${chosenProfile.pages.join(", ")}`
                            : "This profile has no pages a guest can open"
                          : "Guest profiles are set up in Maintenance > Profile Maintenance"}
                      </small>
                    )}
                  </div>
                  <div className="col-12">
                    <label className="form-label" htmlFor="guPurpose">
                      Purpose {required}
                    </label>
                    <textarea
                      id="guPurpose"
                      className={inputClass("purpose")}
                      rows={2}
                      value={form.purpose}
                      maxLength={PURPOSE_MAX}
                      placeholder="e.g. Hardware support for the Head Office (outside IT vendor)"
                      onChange={(e) => setField("purpose", e.target.value)}
                    />
                    {fieldError("purpose")}
                  </div>
                </div>
              </div>
              <div className="modal-footer gap-2">
                <CancelButton onClick={onClose} disabled={saving} />
                <SaveButton
                  type="submit"
                  isSubmitting={saving}
                  isEditing={isEdit}
                />
              </div>
            </form>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

const GuestUsers = () => {
  const [data, setData] = useState({
    guests: [],
    departments: [],
    sponsors: [],
    profiles: [],
    today: toISODate(new Date()),
    maxDays: 366,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // guest, {} = new, null = closed
  const [details, setDetails] = useState(null); // { code, password, name } shown once
  const [resetting, setResetting] = useState("");

  const load = useCallback(async (signal) => {
    setLoading(true);
    try {
      const res = await getGuests({ signal });
      if (!res?.status) throw apiError(res, "Unable to load Guest Users.");
      setData({
        guests: res.data?.guests || [],
        departments: res.data?.departments || [],
        sponsors: res.data?.sponsors || [],
        profiles: res.data?.profiles || [],
        today: res.data?.today || toISODate(new Date()),
        maxDays: res.data?.maxDays || 366,
      });
    } catch (error) {
      if (signal?.aborted) return;
      handleError(error, {
        context: "Load guest users",
        fallback: "Unable to load Guest Users.",
      });
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal); // eslint-disable-line react-hooks/set-state-in-effect
    return () => controller.abort();
  }, [load]);

  const resetPassword = async (g) => {
    const ok = await confirmAction(
      "Reset Password?",
      `${g.name} (${g.code}) gets a new password; the current one stops working.`,
    );
    if (!ok) return;
    try {
      setResetting(g.code);
      const res = await resetGuestPassword(g.code);
      if (!res?.status) throw apiError(res, "Unable to reset the password.");
      setDetails({ code: res.data.code, password: res.data.password, name: g.name });
    } catch (error) {
      handleError(error, {
        context: "Reset guest password",
        fallback: "Unable to reset the password.",
      });
    } finally {
      setResetting("");
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.guests;
    return data.guests.filter((g) =>
      [g.code, g.name, g.organisation, g.dept, g.sponsor, g.purpose, g.profile]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [data.guests, search]);

  const columns = [
    {
      header: "Guest",
      field: "name",
      sortable: true,
      style: { width: "20%" },
      body: (g) => (
        <span>
          {g.name}
          <div className="gu-sub">
            {g.code}
            {g.profile ? ` · ${g.profile}` : ""}
          </div>
        </span>
      ),
    },
    {
      header: "Company",
      field: "organisation",
      sortable: true,
      style: { width: "16%" },
    },
    {
      header: "Department",
      field: "dept",
      sortable: true,
      style: { width: "15%" },
    },
    {
      header: "Works With",
      field: "sponsor",
      sortable: true,
      style: { width: "15%" },
    },
    {
      header: "Valid",
      field: "validTo",
      sortable: true,
      style: { width: "16%" },
      body: (g) => (
        <span>
          {toDMYDate(isoToDate(g.validFrom))} to {toDMYDate(isoToDate(g.validTo))}
        </span>
      ),
    },
    {
      header: "Status",
      field: "state",
      sortable: true,
      style: { width: "10%" },
      body: (g) => {
        const b = STATE_BADGE[g.state] || STATE_BADGE.disabled;
        return <Badge text={b.text} className={b.className} />;
      },
    },
    {
      header: "Action",
      align: "center",
      style: { width: "8%" },
      body: (g) => (
        <SDLActionButtons
          row={g}
          actions={[
            { key: "edit", label: `Edit ${g.name}`, onClick: setEditing },
            {
              key: "reset",
              label: "Reset password",
              icon: "ti ti-key",
              onClick: resetPassword,
              show: (r) => r.status === "A",
              loading: (r) => resetting === r.code,
              disabled: () => Boolean(resetting),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="gu-page" data-sdl-tip>
      <div className="page-header">
        <div className="page-title">
          <h4>Guest Users</h4>
          <h6>ePortal logins for people outside the company</h6>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <BreadcrumbNav
            items={[
              { text: "Home", link: "/eportal/dashboard" },
              { text: "Maintenance" },
              { text: "Guest Users" },
            ]}
          />
        </div>
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          <div className="row g-2 align-items-center mb-3">
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch
                value={search}
                onChange={setSearch}
                placeholder="Search name, company, login ID..."
                className="mb-0"
              />
            </div>
            <div className="col-auto ms-auto">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setEditing({})}
                disabled={loading || !data.departments.length}
              >
                <i className="ti ti-plus me-1" aria-hidden="true" />
                Add Guest
              </button>
            </div>
          </div>
          <div className="company-policies-table">
            <SDLDataTable
              key={search}
              data={rows}
              columns={columns}
              loading={loading}
              emptyMessage={
                loading
                  ? " "
                  : data.guests.length
                    ? "No guests match."
                    : "No guest users yet. Use Add Guest."
              }
              className="company-policies-grid"
              tableStyle={{ width: "100%", tableLayout: "fixed" }}
              removableSort
              paginator
              rows={10}
            />
          </div>
          <p className="gu-foot">
            <i className="ti ti-info-circle me-1" aria-hidden="true" />
            Pages picks the guest profile: for example Guest - Vendor (Helpdesk)
            or Guest - On-site (Helpdesk, Daily Timesheet, Holiday Calendar,
            Conference Room). Guests can only be given those four pages; others
            (e.g. Leave) need an employee record and are not shown to them. To assign tickets
            to a guest (e.g. an outside IT vendor), add them as an extra member
            of the desk in Maintenance &gt; Helpdesk Setup.
          </p>
        </div>
      </div>

      {editing && (
        <GuestModal
          guest={editing.code ? editing : null}
          lists={data}
          onClose={() => setEditing(null)}
          onSaved={(login) => {
            setEditing(null);
            if (login) setDetails(login);
            load();
          }}
        />
      )}
      {details && (
        <LoginDetails details={details} onClose={() => setDetails(null)} />
      )}
    </div>
  );
};

export default GuestUsers;
