import { useRef, useState } from "react";
import { OverlayTrigger, Tooltip } from "react-bootstrap";

export const renderTooltip = (text) => (props) => (
  <Tooltip {...props} className="custom-tooltip-nocss">
    {text}
  </Tooltip>
);

export const IconWithTooltip = ({ text, children }) => (
  <OverlayTrigger
    placement="top"
    delay={{ show: 200, hide: 100 }}
    overlay={renderTooltip(text)}
    container={document.body}
  >
    <span className="d-inline-block">{children}</span>
  </OverlayTrigger>
);



/* Text in a box that cuts it with "..." (className sets the CSS line clamp). The full text
   shows on hover or keyboard focus, but only when some of it is really cut off. */
export const ClampedText = ({ text, className = "" }) => {
  const boxRef = useRef(null);
  const [show, setShow] = useState(false);

  const handleToggle = (next) => {
    const box = boxRef.current;
    setShow(next && !!box && box.scrollHeight > box.clientHeight + 1);
  };

  return (
    <OverlayTrigger
      placement="top"
      delay={{ show: 200, hide: 100 }}
      overlay={renderTooltip(text)}
      container={document.body}
      show={show}
      onToggle={handleToggle}
    >
      <span ref={boxRef} className={className}>{text}</span>
    </OverlayTrigger>
  );
};

export const renderConferenceTooltip = (row) => (props) => (
  <Tooltip {...props} className="custom-tooltip">
    <div><b>Start Time:</b> {row.STARTTIME}</div>
    <div><b>End Time:</b> {row.ENDTIME}</div>
  </Tooltip>
);

