import { useCallback, useEffect, useId, useRef, useState } from "react";
import { searchEmployees } from "../../services/directoryService";
import { getErrorMessage, isCancelledError } from "../../../../shared/services/errorHandler";
import "./quickEmployeeSearch.css";

/*
 * Header quick search (ePortal): type part of a colleague's name (or department, extension)
 * and see their extension at once. The employee code (the login ID) is kept private: it is
 * neither searched nor shown, from any page. "/" jumps to the box,
 * arrow keys move, Enter copies the extension, Esc closes.
 */

const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;

const initials = (name) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

/** Copies text; true when it worked (older browsers / http: select-and-copy fallback). */
const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }
};

const QuickEmployeeSearch = () => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [more, setMore] = useState(false);
  const [searchedFor, setSearchedFor] = useState(""); // the text the results are for
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(null); // id of the row whose extension was copied
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);
  const listId = useId();

  const trimmed = query.trim();

  // Search as the user types (after a short pause); an older answer never replaces a newer one.
  useEffect(() => {
    if (trimmed.length < MIN_CHARS) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchEmployees(trimmed, controller.signal);
        if (!res?.status) throw new Error(res?.message || "Unable to search employees.");
        setResults(res.data?.results || []);
        setMore(!!res.data?.more);
        setSearchedFor(trimmed);
        setActive(0);
        setError("");
      } catch (err) {
        if (controller.signal.aborted || isCancelledError(err)) return;
        setResults([]);
        setSearchedFor(trimmed);
        setError(getErrorMessage(err, "Unable to search employees."));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const close = useCallback(() => setOpen(false), []);

  // Close on a click outside.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) close();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, close]);

  // "/" anywhere (not while typing in a field) jumps to the search box.
  useEffect(() => {
    // Not while typing in a box, where "/" is just a character.
    const isTyping = (t) =>
      t instanceof HTMLElement &&
      (t.isContentEditable ||
        t.tagName === "TEXTAREA" ||
        (t.tagName === "INPUT" &&
          !t.readOnly &&
          !t.disabled &&
          !/^(button|checkbox|radio|submit|reset|file|range|color)$/i.test(t.type)));
    const onKey = (e) => {
      const slash = e.key === "/" || e.code === "NumpadDivide";
      if (!slash || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    // Capture phase: runs before any page handler can stop the key.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const copyExtension = async (person) => {
    if (!person?.extension) return;
    if (await copyText(person.extension)) {
      setCopied(person.id);
      setTimeout(() => setCopied((c) => (c === person.id ? "" : c)), 1500);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      if (query) setQuery("");
      else inputRef.current?.blur();
      close();
      return;
    }
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      copyExtension(results[active]);
    }
  };

  const showPanel = open && trimmed.length >= MIN_CHARS;
  const shown = trimmed.length >= MIN_CHARS ? results : [];

  return (
    <div className="qes" ref={wrapperRef}>
      <div className="qes-box">
        <i className="ti ti-search qes-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          className="qes-input"
          placeholder="Find a colleague's extension"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="Search employees by name, department or extension"
          autoComplete="off"
          spellCheck={false}
        />
        {loading ? (
          <span className="spinner-border spinner-border-sm qes-spin" aria-hidden="true" />
        ) : (
          !query && <kbd className="qes-kbd" title="Shortcut: press / to jump here (when you are not typing in another box)">/</kbd>
        )}
      </div>

      {showPanel && (
        <div className="qes-panel">
          {error && <div className="qes-msg text-danger">{error}</div>}

          {!error && !loading && searchedFor === trimmed && shown.length === 0 && (
            <div className="qes-msg">No active employee matches &quot;{trimmed}&quot;.</div>
          )}

          {shown.length > 0 && (
            <ul className="qes-list" id={listId} role="listbox" aria-label="Employees">
              {shown.map((p, i) => (
                <li
                  key={p.id}
                  role="option"
                  aria-selected={i === active}
                  className={`qes-item${i === active ? " active" : ""}`}
                  onMouseEnter={() => setActive(i)}
                >
                  <span className="qes-avatar" aria-hidden="true">{initials(p.empName)}</span>
                  <span className="qes-who">
                    <span className="qes-name">
                      {p.empName}
                    </span>
                    <span className="qes-meta">
                      {[p.designation, p.department].filter(Boolean).join(" · ") || "-"}
                    </span>
                    {(p.manager || p.email) && (
                      <span className="qes-meta qes-meta--soft">
                        {p.manager && <>Reports to {p.manager}</>}
                        {p.manager && p.email && " · "}
                        {p.email}
                      </span>
                    )}
                  </span>
                  {p.extension ? (
                    <button
                      type="button"
                      className={`qes-ext${copied === p.id ? " copied" : ""}`}
                      onClick={() => copyExtension(p)}
                      title="Copy the extension"
                    >
                      <i className="ti ti-phone" aria-hidden="true" />
                      <span className="qes-ext-no">{p.extension}</span>
                      <span className="qes-ext-hint">{copied === p.id ? "Copied" : "Copy"}</span>
                    </button>
                  ) : (
                    <span className="qes-noext">No extension</span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {more && !error && <div className="qes-foot">More people match: type more of the name.</div>}
        </div>
      )}
    </div>
  );
};

export default QuickEmployeeSearch;
