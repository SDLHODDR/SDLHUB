// Icon and colour of each authorization task type (header task icon and dashboard inbox).
// Colours ("tone-*") are in authorizationMenu.css.
export const TASK_STYLES = {
  109: { icon: "ti-calendar-off", tone: "violet" }, // leave
  346: { icon: "ti-ticket", tone: "blue" }, // ticket booking
  349: { icon: "ti-map-pin", tone: "green" }, // outdoor duty
  22: { icon: "ti-message-2", tone: "amber" }, // outdoor duty post remarks
  21: { icon: "ti-message-check", tone: "teal" }, // review of the post remarks
  357: { icon: "ti-door", tone: "pink" }, // conference room
};
export const DEFAULT_TASK_STYLE = { icon: "ti-clipboard-check", tone: "slate" };

export const taskStyle = (taskId) => TASK_STYLES[taskId] || DEFAULT_TASK_STYLE;

// Page that lists the open requests of one task type.
export const taskPagePath = (taskId) => `/eportal/taskauthorization/${taskId}`;
