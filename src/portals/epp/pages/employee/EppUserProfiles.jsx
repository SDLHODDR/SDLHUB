import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import EppTabs from "../../components/common/EppTabs";
import VendorField from "../vendor/common/VendorField";
import { getProfile, getProfileSetup, saveProfile } from "../../services/eppProfileService";
import { DashTab, MastersTab, MenuTab, TaskTab, UsersTab } from "./ProfileTabs";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppEmployee.css";

const NEW = "__new__";
const TABS = [
  ["menu", "Menu", "ti ti-menu-2"],
  ["task", "Task", "ti ti-checklist"],
  ["dash", "Dashboard", "ti ti-layout-dashboard"],
  ["masters", "Masters", "ti ti-database"],
  ["users", "User Profile", "ti ti-users"],
];
const TAB_PAGES = { menu: MenuTab, task: TaskTab, dash: DashTab, masters: MastersTab, users: UsersTab };

/* Profile code (new only) and name, with Save / Cancel beside them as the old page. */
const ProfileHead = ({ profile, sizes, onSaved, onCancel }) => {
  const initial = profile?.basic || { PROFILE_DESC: "", PROFILE_DETAIL: "" };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSave = async () => {
    if (busy) return;
    const next = {};
    if (!profile && !values.PROFILE_DESC.trim()) next.PROFILE_DESC = "Please enter the profile code.";
    if (!values.PROFILE_DETAIL.trim()) next.PROFILE_DETAIL = "Please enter the profile name.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await saveProfile("basic", profile?.code || "", values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data.profile, res.data.profiles);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save profile", fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="row g-3 align-items-start mb-3"
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      <div className="col-xl-3 col-md-4 col-sm-6">
        <VendorField
          name="PROFILE_DESC"
          label="Profile Code"
          value={values.PROFILE_DESC}
          onChange={setField}
          required
          error={errors.PROFILE_DESC}
          disabled={busy || Boolean(profile)}
          maxLength={sizes.PROFILE_DESC || 10}
          idPrefix="epp-prof"
        />
      </div>
      <div className="col-xl-3 col-md-4 col-sm-6">
        <VendorField
          name="PROFILE_DETAIL"
          label="Profile Name"
          value={values.PROFILE_DETAIL}
          onChange={setField}
          required
          error={errors.PROFILE_DETAIL}
          disabled={busy}
          maxLength={sizes.PROFILE_DETAIL || 40}
          idPrefix="epp-prof"
        />
      </div>
      <div className="col-auto epp-prof-head-actions">
        <SaveButton type="submit" onClick={undefined} isSubmitting={busy} />
        <CancelButton
          onClick={() => {
            if (profile && onCancel) {
              onCancel(); // as the old page: back to an empty new profile
              return;
            }
            setValues(initial);
            setErrors({});
          }}
          disabled={busy}
        />
      </div>
    </form>
  );
};

/*
 * EPP > System > Employee Master > User Profiles (old user_rights.php, "User Profile
 * Maintenance"): a profile's code and name, then what it grants (Menu, Task, Dashboard,
 * Masters; each tab saved on its own) and the users holding it. Opens on an empty new profile.
 */
const EppUserProfiles = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState(NEW);
  const [result, setResult] = useState({ key: null, data: null });
  const [tab, setTab] = useState("menu");
  const [saves, setSaves] = useState(0);

  useEffect(() => {
    let active = true;
    getProfileSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the user profiles page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load user profiles", fallback: "Unable to load the user profiles page." });
        setSetup({ profiles: [], catalog: { menu: [], task: [], dash: [], masters: [], codes: [] }, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (selected === NEW) return undefined;
    let active = true;
    getProfile(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the profile.");
        if (active) setResult({ key: selected, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load profile", fallback: "Unable to load the profile." });
        setResult({ key: selected, data: null });
      });
    return () => {
      active = false;
    };
  }, [selected]);

  const pickerOptions = useMemo(() => (setup?.profiles || []).map((p) => ({ value: p.code, label: p.label })), [setup]);

  const pageTitle = entry?.screen.name || "User Profiles";
  if (setup === null) return <SDLPageLoader />;

  const isNew = selected === NEW;
  const loading = !isNew && result.key !== selected;
  const profile = !isNew && !loading ? result.data : null;

  const open = (code) => {
    setSelected(code);
    setTab("menu");
  };
  const handleSaved = (next, list) => {
    if (list) setSetup((prev) => ({ ...prev, profiles: list }));
    setResult({ key: next.code, data: next });
    setSelected(next.code);
    setSaves((v) => v + 1);
  };

  const TabPage = TAB_PAGES[tab];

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
            <h5 className="epp-mst-title">{isNew ? "New Profile" : "Profile Details"}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="user_rights" code={isNew ? "" : selected} disabled={setup.failed} />
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={isNew ? "" : selected}
                  options={pickerOptions}
                  onChange={(next) => next && next !== selected && open(next)}
                  placeholder={`Select profile (${pickerOptions.length})`}
                  isClearable={false}
                  isDisabled={setup.failed}
                />
              </div>
              <EppAddButton onClick={() => open(NEW)} disabled={setup.failed || isNew} />
            </div>
          </div>

          {loading && <SDLPageLoader />}
          {!isNew && !loading && !profile && (
            <div className="text-center text-muted py-5">Unable to load this profile.</div>
          )}

          {(isNew || profile) && (
            <>
              <ProfileHead
                key={profile ? `${profile.code}/${saves}` : "new"}
                profile={profile}
                sizes={setup.sizes?.BCS_PROFILES || {}}
                onSaved={handleSaved}
                onCancel={() => open(NEW)}
              />

              <EppTabs
                tabs={TABS.map(([key, label, icon]) => ({
                  key,
                  label,
                  icon,
                  count: key === "users" && profile ? profile.users.length : undefined,
                  disabled: !profile,
                }))}
                active={tab}
                onChange={setTab}
              >
                <>
                  {isNew && (
                    <div className="epp-vnd-note">
                      <i className="ti ti-info-circle" />
                      <span>
                        Save the profile code and name first; then give it screens, tasks, dashboard and masters.
                      </span>
                    </div>
                  )}

                  {profile && (
                    <TabPage
                      key={`${tab}/${profile.code}/${saves}`}
                      profile={profile}
                      catalog={setup.catalog}
                      onSaved={(next) => handleSaved(next)}
                    />
                  )}
                </>
              </EppTabs>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppUserProfiles;
