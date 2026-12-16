import { useState } from "react";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { npdAction, saveNpd } from "../../../services/eppNpdService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

/*
 * The form of the Stages / Activities tab: empty to add a row, filled from the table to change one.
 *   empty       the empty form;  valuesOf(row)  a row's values
 *   validate    (form, openId) => errors;  payload(form, openId) => the save request
 *   onRecord    gets the NPD after a save or removal;  formRef  the <form>, to scroll to
 */
const useNpdItem = ({ npdId, kind, empty, valuesOf, validate, payload, onRecord, formRef }) => {
  const [openId, setOpenId] = useState(""); // the row being changed, "" = a new one
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const open = (row) => {
    setOpenId(row ? row.id : "");
    setForm(row ? valuesOf(row) : empty);
    setErrors({});
    if (row) formRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    const next = validate(form, openId);
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setBusy(true);
    try {
      const res = await saveNpd({ ...payload(form, openId), kind, id: npdId });
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      onRecord(saved.record);
      open(null);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else handleError(error, { context: `Save NPD ${kind}`, fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (busy || !(await confirmAction(`Remove this ${kind}?`, `${row.seq}. ${row.label} will be removed.`))) return;
    setBusy(true);
    try {
      const res = await npdAction(npdId, kind === "stage" ? "deleteStage" : "deleteActivity", row.id);
      const saved = ok(res, "Unable to remove.");
      notifySuccess(res.message);
      onRecord(saved.record);
      if (row.id === openId) open(null);
    } catch (error) {
      handleError(error, { context: `Remove NPD ${kind}`, fallback: "Unable to remove." });
    } finally {
      setBusy(false);
    }
  };

  return { openId, form, errors, busy, open, setField, save, remove };
};

export default useNpdItem;
