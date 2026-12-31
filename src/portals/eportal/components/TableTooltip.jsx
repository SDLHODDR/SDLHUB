import { useEffect, useState } from "react";
import { Overlay, Tooltip } from "react-bootstrap";

const SHOW_DELAY = 200;
const LONG_TEXT = 150;

// A title that is a label, not a tooltip: frames (read out by screen readers), and
// anything marked data-native-title to keep the browser's own tooltip.
const NOT_A_TOOLTIP = "iframe, object, embed, [data-native-title]";

const plain = (text) => String(text || "").replace(/\s+/g, " ").trim();

/* Some of the element's text is cut off by its own box or its table cell. */
const isCutOff = (el) => {
  for (let box = el; box; box = box.parentElement) {
    if (box.clientWidth && (box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1)) return true;
    if (box.matches("td, th")) return false;
  }
  return false;
};

/* A title that only repeats the text already readable in the cell needs no tooltip. */
const addsNothing = (el, title) =>
  plain(el.textContent).replace(/\s*(\.\.\.|…)$/, "") === title && !isCutOff(el);

/*
 * The ePortal tooltip for every title="" on an ePortal page (header, menus, tables, popups),
 * in place of the browser's own black one, which CSS cannot style. Mounted once in MainLayout
 * for ePortal only: an element only needs the usual title attribute (data-sdl-tip is no longer
 * needed). The look is in shared/assets/css/eportal.css.
 */
const TableTooltip = () => {
  const [tip, setTip] = useState(null); // { el, text }

  useEffect(() => {
    let current = null; // { el, title } under the mouse; its title is taken off meanwhile
    let timer = null;

    const hide = () => {
      clearTimeout(timer);
      setTip(null);
    };

    const leave = () => {
      hide();
      if (current && !current.el.hasAttribute("title")) current.el.setAttribute("title", current.title);
      current = null;
    };

    const handleOver = (event) => {
      const over = event.target instanceof Element ? event.target : null;
      const el = over?.closest("[title]");
      // Still on the same element, and not on something inside it with its own title
      if (current?.el.contains(over) && (!el || !current.el.contains(el) || el === current.el)) return;

      leave();
      const title = el?.getAttribute("title");
      if (!title || el.matches(NOT_A_TOOLTIP)) return;

      current = { el, title };
      el.removeAttribute("title"); // or the browser shows its own as well
      const text = title.trim();
      if (!text || addsNothing(el, plain(text))) return;
      timer = setTimeout(() => {
        if (el.isConnected) setTip({ el, text });
      }, SHOW_DELAY);
    };

    const handleKey = (event) => {
      if (event.key === "Escape") hide();
    };

    document.addEventListener("mouseover", handleOver);
    document.documentElement.addEventListener("mouseleave", leave);
    document.addEventListener("mousedown", hide);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("keydown", handleKey);
    return () => {
      leave();
      document.removeEventListener("mouseover", handleOver);
      document.documentElement.removeEventListener("mouseleave", leave);
      document.removeEventListener("mousedown", hide);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    // Above the element, or below it when there is no room above (the header, the top of a popup):
    // react-bootstrap only flips "auto" placements unless flip is set.
    <Overlay target={tip?.el ?? null} show={!!tip} placement="top" flip container={document.body} transition={false}>
      {(props) => (
        <Tooltip {...props} className={`show table-tooltip ${tip?.text.length > LONG_TEXT ? "is-long" : ""}`}>
          {tip?.text}
        </Tooltip>
      )}
    </Overlay>
  );
};

export default TableTooltip;
