import { useEffect, useMemo, useRef, useState } from "react";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";

/*
 * A select over a long server-side list (items, BOMs): shows the first matches, and searches
 * the server as the user types.
 *   search(q)        returns the API answer: { status, data: [{ value, label }] }
 *   value / current  the chosen value and its option ({ value, label }), so it shows before
 *                    any search; onChange(value, option)
 */
const EppSearchSelect = ({
  value,
  current,
  search,
  onChange,
  placeholder = "Type to search",
  isDisabled = false,
  isClearable = false,
  hasError = false,
}) => {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(!isDisabled);
  const ticket = useRef(0);
  const timer = useRef(null);

  // Results of the latest search only (an older answer arriving late is dropped).
  const fetchResults = (q) => {
    const mine = ++ticket.current;
    search(q)
      .then((res) => mine === ticket.current && setResults(res?.status ? res.data || [] : []))
      .catch((error) => !error?.cancelled && mine === ticket.current && setResults([]))
      .finally(() => mine === ticket.current && setLoading(false));
  };

  // The first matches when the select opens for use. `search` is a fixed service function.
  useEffect(() => {
    if (!isDisabled) fetchResults("");
    return () => {
      ticket.current += 1;
      clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDisabled]);

  const options = useMemo(() => {
    if (!current?.value || results.some((o) => o.value === current.value)) return results;
    return [current, ...results];
  }, [results, current]);

  return (
    <SDLReactSelect
      value={value}
      options={options}
      onChange={(next, option) => onChange(next, option)}
      onFilterChange={(text) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          setLoading(true);
          fetchResults(text);
        }, 300);
      }}
      placeholder={placeholder}
      isLoading={loading}
      isDisabled={isDisabled}
      isClearable={isClearable}
      hasError={hasError}
    />
  );
};

export default EppSearchSelect;
