import { useEffect, useRef } from "react";
import { CKEditor } from "@ckeditor/ckeditor5-react";
import {
  ClassicEditor,
  Essentials,
  Paragraph,
  Heading,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Subscript,
  Superscript,
  Link,
  AutoLink,
  List,
  Alignment,
  HorizontalLine,
  RemoveFormat,
  SourceEditing,
} from "ckeditor5";
import "ckeditor5/ckeditor5.css";

// The old page's toolbar (Trumbowyg), in CKEditor terms.
const CONFIG = {
  licenseKey: "GPL",
  plugins: [
    Essentials,
    Paragraph,
    Heading,
    Bold,
    Italic,
    Underline,
    Strikethrough,
    Subscript,
    Superscript,
    Link,
    AutoLink,
    List,
    Alignment,
    HorizontalLine,
    RemoveFormat,
    SourceEditing,
  ],
  toolbar: [
    "sourceEditing",
    "|",
    "undo",
    "redo",
    "|",
    "heading",
    "|",
    "bold",
    "italic",
    "underline",
    "strikethrough",
    "|",
    "superscript",
    "subscript",
    "|",
    "link",
    "|",
    "alignment",
    "|",
    "bulletedList",
    "numberedList",
    "|",
    "horizontalLine",
    "removeFormat",
  ],
  link: { addTargetToExternalLinks: true, defaultProtocol: "https://" },
};

/*
 * Rich text box for the holiday instructions (HTML). value / onChange(html); the editor follows
 * `value` when it is changed from outside (a rule opened for editing, the form cleared).
 */
const HolidayRuleEditor = ({ value, onChange, disabled, hasError }) => {
  const editorRef = useRef(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && (value || "") !== editor.getData()) editor.setData(value || "");
  }, [value]);

  return (
    <div className={`epp-hrl-editor${hasError ? " is-invalid" : ""}`}>
      <CKEditor
        editor={ClassicEditor}
        config={CONFIG}
        data={value || ""}
        disabled={disabled}
        onReady={(editor) => {
          editorRef.current = editor;
        }}
        onChange={(_event, editor) => onChange(editor.getData())}
        onAfterDestroy={() => {
          editorRef.current = null;
        }}
      />
    </div>
  );
};

export default HolidayRuleEditor;
