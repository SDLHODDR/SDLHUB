import Select from "react-select";
import { sdlSelectStyles } from "./SDLReactSelect";

const pad2 = (n) => String(n).padStart(2, "0");
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => ({ value: pad2(i), label: pad2(i) }));
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) => ({ value: pad2(i), label: pad2(i) }));

// Inner selects have no border of their own; the wrapper draws one box around "HH : MM".
const innerStyles = {
  ...sdlSelectStyles(false),
  control: (base) => ({
    ...base,
    minHeight: 36,
    border: "none",
    boxShadow: "none",
    background: "transparent",
    fontSize: 13,
    cursor: "pointer",
  }),
  valueContainer: (base) => ({ ...base, padding: "0 4px", justifyContent: "center" }),
  singleValue: (base) => ({ ...base, fontWeight: 600 }),
  placeholder: (base) => ({ ...base, color: "#adb5bd" }),
  indicatorSeparator: () => ({ display: "none" }),
  dropdownIndicator: (base) => ({ ...base, padding: "0 2px", "& svg": { width: 14, height: 14 } }),
  // compact list: about 6 entries visible, scroll for the rest
  menu: (base) => ({ ...base, minWidth: 64 }),
  menuList: (base) => ({ ...base, maxHeight: 180 }),
  option: (base) => ({ ...base, padding: "5px 10px", fontSize: 13 }),
};

/**
 * 24-hour time as two dropdowns (HH and MM) grouped in one box, so it reads "14 : 20".
 * value is "HH:MM" (extra ":SS" is ignored). Picking an hour with no minute fills "00",
 * so the value is never half-filled. onChange gets { target: { name, id, value } }
 * like a normal input, so existing handleChange functions work unchanged.
 */
const SDLTimeSelect = ({ name, id, value = "", onChange, disabled = false, hasError = false }) => {
  const [hour = "", minute = ""] = (value || "").split(":");

  const emit = (h, m) => {
    const next = h ? `${h}:${m || "00"}` : "";
    onChange?.({ target: { name, id: id || name, value: next } });
  };

  const hourOpt = HOUR_OPTIONS.find((o) => o.value === hour) || null;
  const minuteOpt = hour ? MINUTE_OPTIONS.find((o) => o.value === minute) || null : null;

  return (
    <div
      id={id || name}
      className={`sdl-time-select d-flex align-items-center${hasError ? " has-error is-invalid" : ""}${disabled ? " disabled" : ""}`}
    >
      <div className="sdl-time-part">
        <Select
          inputId={`${id || name}_HH`}
          aria-label="Hours"
          value={hourOpt}
          options={HOUR_OPTIONS}
          onChange={(o) => emit(o ? o.value : "", minute)}
          placeholder="HH"
          isDisabled={disabled}
          isSearchable
          styles={innerStyles}
          menuPortalTarget={document.body}
          menuPosition="fixed"
          classNamePrefix="sdl-rs"
        />
      </div>
      <span className="sdl-time-sep">:</span>
      <div className="sdl-time-part">
        <Select
          inputId={`${id || name}_MM`}
          aria-label="Minutes"
          value={minuteOpt}
          options={MINUTE_OPTIONS}
          onChange={(o) => emit(hour || "00", o ? o.value : "00")}
          placeholder="MM"
          isDisabled={disabled}
          isSearchable
          styles={innerStyles}
          menuPortalTarget={document.body}
          menuPosition="fixed"
          classNamePrefix="sdl-rs"
        />
      </div>
    </div>
  );
};

export default SDLTimeSelect;
