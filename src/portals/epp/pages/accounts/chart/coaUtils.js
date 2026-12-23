import { useState } from "react";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

/* Chart of Account helpers. */

export const STATUS_BADGE = { A: ["Active", "bg-success"], N: ["Inactive", "bg-secondary"] };
export const YES_NO_BADGE = { Y: ["Active", "bg-success"], N: ["Inactive", "bg-secondary"] };

/** Label of a value in [{value, label}] (the value itself when not listed). */
export const optLabel = (options, value) => (options || []).find((o) => o.value === value)?.label || value || "";

/** "CODE - DESCR" picker options; inactive ones marked. */
export const recordOptions = (rows, isActive) =>
  rows.map((r) => ({ value: r.code, label: `${r.code} - ${r.descr}${isActive(r) ? "" : " (Inactive)"}` }));

/**
 * Form state of one record, as [form, bindForm] (bindForm: the <form>'s ref). form: values, errors (shown
 * inline), saving, and save(request, onSaved) which checks
 * `validate(values)` first, then shows the server's field errors inline or its message.
 */
export const useCoaForm = (initial, validate, context) => {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formEl, bindForm] = useState(null); // the <form>, set by its ref callback

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };
  const showErrors = (next) => {
    setErrors(next);
    setTimeout(() => focusFirstInvalid(formEl), 0);
  };
  const reset = () => {
    setValues(initial);
    setErrors({});
  };
  const save = async (request, onSaved) => {
    if (saving) return;
    const next = validate(values);
    if (Object.keys(next).length) return showErrors(next);
    setSaving(true);
    try {
      const res = await request(values);
      const data = ok(res, "Unable to save.");
      notifySuccess(res.message || "Saved.");
      onSaved(data);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) showErrors(fe);
      else handleError(error, { context, fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };
  return [{ values, setValues, setField, errors, setErrors, saving, save, reset }, bindForm];
};

/** Required-field checks: { FIELD: message } for the empty ones. */
export const requireFields = (values, fields) =>
  Object.fromEntries(
    Object.entries(fields)
      .filter(([name]) => !String(values[name] ?? "").trim())
      .map(([name, message]) => [name, message]),
  );
