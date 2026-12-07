import { useEffect, useRef, useState } from "react";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { removeProfileUser, saveProfile } from "../../services/eppProfileService";

/* A tick box; `partial` shows the indeterminate state (some of a group ticked). */
const Tick = ({ checked, partial = false, onChange, disabled, children, strong = false, off = false }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = partial && !checked;
  }, [partial, checked]);
  return (
    <label className={`epp-prof-tick${off ? " is-off" : ""}${strong ? " is-strong" : ""}`}>
      <input
        ref={ref}
        type="checkbox"
        className="form-check-input"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
      />
      <span>{children}</span>
    </label>
  );
};

/* Ticks one / many ids on or off in a Set (returns a new Set). */
const setMany = (set, ids, on) => {
  const next = new Set(set);
  ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
  return next;
};
const groupState = (set, ids) => {
  const n = ids.filter((id) => set.has(id)).length;
  return { all: ids.length > 0 && n === ids.length, some: n > 0 };
};

/*
 * The Save / Cancel frame of a tick tab: `initial` {key: [ids]} -> sets; save(sets) -> row.
 * children({ sets, setSet, busy }). onSaved(profile).
 */
const TickForm = ({ profile, section, initial, toRow, onSaved, children }) => {
  const start = () => Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, new Set(v)]));
  const [sets, setSets] = useState(start);
  const [busy, setBusy] = useState(false);
  const setSet = (key, next) => setSets((prev) => ({ ...prev, [key]: next }));

  const handleSave = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await saveProfile(section, profile.code, toRow(sets));
      if (!res?.status) throw new Error(res?.message || "Unable to save.");
      notifySuccess(res.message || "Saved.");
      onSaved(res.data.profile);
    } catch (error) {
      handleError(error, { context: "Save profile", fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {children({ sets, setSet, busy })}
      <div className="epp-vnd-form-actions">
        <SaveButton type="button" onClick={handleSave} isSubmitting={busy} />
        <CancelButton onClick={() => setSets(start())} disabled={busy} />
      </div>
    </>
  );
};

/* Menu: module (all its screens) > menu (its screens) > screens. Unticked screens in red, as before. */
export const MenuTab = ({ profile, catalog, onSaved }) => (
  <TickForm
    profile={profile}
    section="menu"
    initial={{ menu: profile.menu }}
    toRow={(s) => ({ values: [...s.menu] })}
    onSaved={onSaved}
  >
    {({ sets, setSet, busy }) => {
      const set = sets.menu;
      if (!catalog.menu.length) return <div className="text-muted py-4 text-center">No screens.</div>;
      return catalog.menu.map((mod) => {
        const modIds = mod.menus.flatMap((m) => m.items.map((i) => i.id));
        const ms = groupState(set, modIds);
        return (
          <div className="epp-prof-group" key={mod.id}>
            <div className="epp-prof-group-head">
              <Tick
                strong
                checked={ms.all}
                partial={ms.some}
                onChange={(on) => setSet("menu", setMany(set, modIds, on))}
                disabled={busy}
              >
                {mod.name}
              </Tick>
            </div>
            {mod.menus.map((menu) => {
              const ids = menu.items.map((i) => i.id);
              const st = groupState(set, ids);
              return (
                <div className="epp-prof-row" key={menu.id}>
                  <div className="epp-prof-row-head">
                    <Tick
                      checked={st.all}
                      partial={st.some}
                      onChange={(on) => setSet("menu", setMany(set, ids, on))}
                      disabled={busy}
                    >
                      {menu.name}
                    </Tick>
                  </div>
                  <div className="epp-prof-items">
                    {menu.items.map((item) => (
                      <Tick
                        key={item.id}
                        checked={set.has(item.id)}
                        off={!set.has(item.id)}
                        onChange={(on) => setSet("menu", setMany(set, [item.id], on))}
                        disabled={busy}
                      >
                        {item.name}
                      </Tick>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        );
      });
    }}
  </TickForm>
);

/* Task: per module, its tasks (notifications marked with a bell, after the tasks). */
export const TaskTab = ({ profile, catalog, onSaved }) => (
  <TickForm
    profile={profile}
    section="task"
    initial={{ task: profile.task }}
    toRow={(s) => ({ values: [...s.task] })}
    onSaved={onSaved}
  >
    {({ sets, setSet, busy }) => {
      const set = sets.task;
      if (!catalog.task.length) return <div className="text-muted py-4 text-center">No tasks.</div>;
      return catalog.task.map((mod) => {
        const ids = mod.items.map((i) => i.id);
        const st = groupState(set, ids);
        return (
          <div className="epp-prof-row" key={mod.id}>
            <div className="epp-prof-row-head">
              <Tick
                strong
                checked={st.all}
                partial={st.some}
                onChange={(on) => setSet("task", setMany(set, ids, on))}
                disabled={busy}
              >
                {mod.name}
              </Tick>
            </div>
            <div className="epp-prof-items">
              {mod.items.map((item) => (
                <Tick
                  key={item.id}
                  checked={set.has(item.id)}
                  off={!set.has(item.id)}
                  onChange={(on) => setSet("task", setMany(set, [item.id], on))}
                  disabled={busy}
                >
                  {item.name}
                  {item.notify && <i className="ti ti-bell ms-1" title="Notification" />}
                </Tick>
              ))}
            </div>
          </div>
        );
      });
    }}
  </TickForm>
);

/* One flat list with an "all" tick on the left (Dashboard, Masters, Master Codes). */
const FlatRow = ({ title, items, set, onChange, busy }) => {
  const ids = items.map((i) => i.id);
  const st = groupState(set, ids);
  return (
    <div className="epp-prof-row">
      <div className="epp-prof-row-head">
        <Tick
          strong
          checked={st.all}
          partial={st.some}
          onChange={(on) => onChange(setMany(set, ids, on))}
          disabled={busy}
        >
          {title}
        </Tick>
      </div>
      <div className="epp-prof-items">
        {items.length === 0 && <span className="text-muted">None.</span>}
        {items.map((item) => (
          <Tick
            key={item.id}
            checked={set.has(item.id)}
            off={!set.has(item.id)}
            onChange={(on) => onChange(setMany(set, [item.id], on))}
            disabled={busy}
          >
            {item.name}
          </Tick>
        ))}
      </div>
    </div>
  );
};

export const DashTab = ({ profile, catalog, onSaved }) => (
  <TickForm
    profile={profile}
    section="dash"
    initial={{ dash: profile.dash }}
    toRow={(s) => ({ values: [...s.dash] })}
    onSaved={onSaved}
  >
    {({ sets, setSet, busy }) => (
      <FlatRow title="Dashboard" items={catalog.dash} set={sets.dash} onChange={(n) => setSet("dash", n)} busy={busy} />
    )}
  </TickForm>
);

export const MastersTab = ({ profile, catalog, onSaved }) => (
  <TickForm
    profile={profile}
    section="masters"
    initial={{ masters: profile.masters, codes: profile.codes }}
    toRow={(s) => ({ masters: [...s.masters], codes: [...s.codes] })}
    onSaved={onSaved}
  >
    {({ sets, setSet, busy }) => (
      <>
        <FlatRow
          title="Masters"
          items={catalog.masters}
          set={sets.masters}
          onChange={(n) => setSet("masters", n)}
          busy={busy}
        />
        <FlatRow
          title="Master Codes"
          items={catalog.codes}
          set={sets.codes}
          onChange={(n) => setSet("codes", n)}
          busy={busy}
        />
      </>
    )}
  </TickForm>
);

/* User Profile: the users holding the profile; one can be taken off it. */
export const UsersTab = ({ profile, onSaved }) => {
  const [busy, setBusy] = useState("");

  const handleRemove = async (user) => {
    const ok = await confirmAction(
      "Remove user?",
      `${user.empCode || user.userCode} - ${user.name} will no longer have profile ${profile.basic.PROFILE_DESC}.`,
    );
    if (!ok) return;
    setBusy(user.userCode);
    try {
      const res = await removeProfileUser(profile.code, user.userCode);
      if (!res?.status) throw new Error(res?.message || "Unable to remove the user.");
      notifySuccess(res.message || "Removed.");
      onSaved(res.data.profile);
    } catch (error) {
      handleError(error, { context: "Remove profile user", fallback: "Unable to remove the user." });
    } finally {
      setBusy("");
    }
  };

  if (!profile.users.length) return <div className="text-muted py-4 text-center">No users have this profile.</div>;
  return (
    <div className="epp-prof-users">
      {profile.users.map((user) => (
        <div className="epp-prof-user" key={user.userCode}>
          <span>
            <b>{user.empCode || user.userCode}</b> - {user.name}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            title="Remove from this profile"
            onClick={() => handleRemove(user)}
            disabled={Boolean(busy)}
          >
            {busy === user.userCode ? (
              <span className="spinner-border spinner-border-sm" />
            ) : (
              <i className="ti ti-trash" />
            )}
          </button>
        </div>
      ))}
    </div>
  );
};
