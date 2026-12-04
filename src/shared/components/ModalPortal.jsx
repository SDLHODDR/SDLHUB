import { useEffect } from "react";
import { createPortal } from "react-dom";

/*
 * Renders a hand-built Bootstrap modal ("modal fade show d-block") at the end of
 * <body>. Inside a page section (e.g. a tab panel) the modal is trapped in that
 * section's stacking context, so elements such as the tab bar (z-index 2) were
 * drawn over it. In <body> its own z-index (1055) applies.
 *
 * While open it also locks the page behind it (as Bootstrap's own modals do):
 * no second scrollbar, and the page does not scroll under the modal.
 */

// Several modals can be open at once (one over another): unlock on the last close.
let openCount = 0;

const ModalPortal = ({ children }) => {
  useEffect(() => {
    const body = document.body;
    if (openCount === 0) {
      // Keep the layout from shifting when the page scrollbar disappears.
      const scrollbar = window.innerWidth - document.documentElement.clientWidth;
      body.dataset.modalPortalPadding = body.style.paddingRight;
      if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
      body.classList.add("modal-open");
      body.style.overflow = "hidden";
    }
    openCount += 1;

    return () => {
      openCount -= 1;
      if (openCount === 0) {
        body.classList.remove("modal-open");
        body.style.overflow = "";
        body.style.paddingRight = body.dataset.modalPortalPadding || "";
        delete body.dataset.modalPortalPadding;
      }
    };
  }, []);

  return createPortal(children, document.body);
};

export default ModalPortal;
