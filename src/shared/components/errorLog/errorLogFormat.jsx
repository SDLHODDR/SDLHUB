/*
 * Helpers for the error log pages (ErrorLogDetails.jsx, ePortal ViewLog, EPP EppErrorLogs).
 */

/**
 * SQL for the details popup: columns run on across the width and only the main clauses
 * start a new line, so the whole query fits without scrolling. A query with "--" comments
 * is left as it is (joining its lines would comment out the rest).
 */
export const compactSql = (sql = "") => {
  if (sql.includes("--")) return sql;

  let depth = 0;

  return sql
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      / ?(?:[()]|\b(?:FROM|WHERE|GROUP BY|ORDER BY|HAVING|UNION|SET|VALUES|(?:(?:LEFT|RIGHT|FULL|INNER|CROSS) (?:OUTER )?)?JOIN)\b)/gi,
      (part) => {
        const word = part.trim();
        if (word === "(") depth += 1;
        if (word === ")") depth -= 1;
        if (word === "(" || word === ")" || depth > 0) return part;
        return `\n${word}`;
      },
    )
    .trim();
};

const SQL_WORDS =
  /\b(SELECT|DISTINCT|FROM|WHERE|AND|OR|NOT|IN|IS|NULL|LIKE|BETWEEN|EXISTS|CASE|WHEN|THEN|ELSE|END|AS|ON|LEFT|RIGHT|FULL|INNER|OUTER|CROSS|JOIN|GROUP|ORDER|BY|HAVING|UNION|ALL|ASC|DESC|INSERT|INTO|VALUES|UPDATE|SET|DELETE|MERGE|BEGIN|DECLARE)\b|('(?:[^']|'')*')/gi;

/** The query with its keywords and 'text values' coloured. */
export const highlightSql = (sql) => {
  const parts = [];
  let last = 0;

  for (const match of sql.matchAll(SQL_WORDS)) {
    parts.push(sql.slice(last, match.index));
    parts.push(
      <span key={match.index} className={match[2] ? "log-sql-text" : "log-sql-word"}>
        {match[0]}
      </span>,
    );
    last = match.index + match[0].length;
  }

  return [...parts, sql.slice(last)];
};

/** Badge colour for the common Oracle errors. */
export const getBadgeClass = (code = "") => {
  switch (code) {
    case "ORA-12899":
      return "bg-danger";
    case "ORA-01400":
      return "bg-warning text-dark";
    case "ORA-00001":
      return "bg-info";
    case "ORA-00942":
      return "bg-primary";
    case "ORA-06502":
      return "bg-dark";
    default:
      return "bg-secondary";
  }
};

/** The message without its code (the code has its own badge), the sizes of ORA-12899 on a line of their own. */
export const formatMessage = (message = "") => {
  const text = message.replace(/^(?:Oracle Error\s*:\s*)?(?:ORA-\d+:\s*)?/i, "");

  // ORA-12899: value too large for column ... (actual: 12, maximum: 10)
  return text.replace(/\s*\(actual:\s*(\d+),\s*maximum:\s*(\d+)\)/i, "\nActual: $1, maximum: $2");
};

/** Text a search box matches: time, user, code and message. */
export const errorLogMatches = (log, keyword) =>
  [log.time, log.user, log.errorCode, log.message].some((v) => (v || "").toLowerCase().includes(keyword));
