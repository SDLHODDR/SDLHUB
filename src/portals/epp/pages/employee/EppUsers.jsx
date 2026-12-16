import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import { getUser, getUserSetup } from "../../services/eppUserService";
import UserForm from "./UserForm";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppEmployee.css";

const STATUS = { A: ["Active", "bg-success"], N: ["Inactive", "bg-secondary"] };

/*
 * EPP > System > Employee Master > Users (old users.php, "User Maintenance"): pick an employee
 * to see / change their EPP login and access (sites, profiles, departments, payroll and
 * attendance groups, financial years). An employee without a login gets one on Save. Opens
 * on the empty form, where a new login can also be typed in and saved.
 */
const EppUsers = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState("");
  const [result, setResult] = useState({ key: null, data: null });
  const [saves, setSaves] = useState(0);

  useEffect(() => {
    let active = true;
    getUserSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the users page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load users page", fallback: "Unable to load the users page." });
        setSetup({ users: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    getUser(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the user.");
        if (active) setResult({ key: selected, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load user", fallback: "Unable to load the user." });
        setResult({ key: selected, data: null });
      });
    return () => {
      active = false;
    };
  }, [selected]);

  const pickerOptions = useMemo(() => (setup?.users || []).map((u) => ({ value: u.code, label: u.label })), [setup]);

  const pageTitle = entry?.screen.name || "Users";
  if (setup === null) return <SDLPageLoader />;

  const loading = Boolean(selected) && result.key !== selected;
  const record = selected && !loading ? result.data : null;
  const status = record?.isNew
    ? ["No Login", "bg-warning"]
    : STATUS[record?.status] || [record?.status, "bg-secondary"];

  const handleSaved = (user) => {
    setResult({ key: user.code, data: user });
    setSelected(user.code);
    setSaves((v) => v + 1);
    setSetup((prev) => ({
      ...prev,
      users: prev.users.some((u) => u.code === user.code)
        ? prev.users.map((u) => (u.code === user.code ? { ...u, status: user.status } : u))
        : [...prev.users, { code: user.code, label: `${user.code} - ${user.name || user.code}`, status: user.status }],
    }));
  };

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "System" },
            { text: entry?.menu.name || "Employee Master" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {record ? "User Details" : "Users"}
              {!record && <span className="epp-mst-count">{pickerOptions.length}</span>}
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="users" code={selected} disabled={setup.failed} />
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={selected}
                  options={pickerOptions}
                  onChange={(next) => next && next !== selected && setSelected(next)}
                  placeholder={`Select employee (${pickerOptions.length})`}
                  isClearable={false}
                  isDisabled={setup.failed}
                />
              </div>
            </div>
          </div>

          {loading && <SDLPageLoader />}

          {selected && !loading && !record && (
            <div className="text-center text-muted py-5">Unable to load this employee.</div>
          )}

          {record && (
            <div className="epp-vnd-head">
              <span className="epp-vnd-code">
                {record.code}
                {record.name && <> - {record.name}</>}
              </span>
              <Badge text={status[0]} className={status[1]} />
              {record.changedOn && (
                <span>
                  <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                  {record.changedBy && (
                    <>
                      {" "}
                      by <b>{record.changedBy}</b>
                    </>
                  )}
                </span>
              )}
            </div>
          )}

          {record?.isNew && (
            <div className="epp-vnd-note">
              <i className="ti ti-info-circle" />
              <span>
                This employee has no EPP login yet. Save to create it; the first password is the employee code.
              </span>
            </div>
          )}

          {(record || !selected) && (
            <UserForm
              key={record ? `${record.code}/${saves}` : "empty"}
              record={record}
              setup={setup}
              onSaved={handleSaved}
              onCancel={() => setSelected("")}
            />
          )}
        </div>
      </div>
    </>
  );
};

export default EppUsers;
