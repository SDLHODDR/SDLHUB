import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import {
  fetchNotifications as fetchNotificationsRequest,
  markNotificationRead as markNotificationReadRequest,
  markAllNotificationsRead as markAllNotificationsReadRequest,
} from "../services/notificationService";

const initialState = {
  items: [],
  unreadCount: 0,
  status: "idle",
  error: null,
  markingReadIds: [],
  markingAll: false,
  portal: null,
  currentRequestId: null,
};

const getNotificationRows = (response) => {
  const payload = response?.data ?? response;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.results?.[0]?.items)) {
    return payload.results[0].items;
  }
  return [];
};

const isUnread = (item) => !(item.VIEWED_ON ?? item.viewed_on);

const refreshUnreadCount = (state) => {
  state.unreadCount = state.items.filter(isUnread).length;
};

export const getNotifications = createAsyncThunk(
  "notifications/getAll",
  async (portal, { rejectWithValue }) => {
    try {
      const response = await fetchNotificationsRequest(portal);
      if (response?.status === false) {
        return rejectWithValue(response.message || "Unable to load notifications.");
      }
      return getNotificationRows(response);
    } catch (error) {
      return rejectWithValue(error?.message || "Unable to load notifications.");
    }
  },
  {
    condition: (portal, { getState }) => {
      const state = getState().notifications;
      return !(
        state.portal === portal &&
        ["loading", "succeeded"].includes(state.status)
      );
    },
  },
);

export const markNotificationRead = createAsyncThunk(
  "notifications/markRead",
  async ({ id, portal }, { rejectWithValue }) => {
    try {
      const response = await markNotificationReadRequest({ ID: id, portal });
      if (response?.status === false) {
        return rejectWithValue(response.message || "Unable to archive notification.");
      }
      return { id, portal, viewedOn: new Date().toISOString() };
    } catch (error) {
      return rejectWithValue(error?.message || "Unable to archive notification.");
    }
  },
  {
    condition: ({ id, portal }, { getState }) =>
      !getState().notifications.markingReadIds.includes(`${portal}:${id}`),
  },
);

/* Every unread notification in the list (up to the newest one shown) becomes read. */
export const markAllNotificationsRead = createAsyncThunk(
  "notifications/markAllRead",
  async ({ portal }, { getState, rejectWithValue }) => {
    const ids = getState().notifications.items
      .filter(isUnread)
      .map((item) => Number(item.ID ?? item.id))
      .filter((id) => Number.isFinite(id));
    if (!ids.length) return { portal, maxId: 0, viewedOn: null };
    const maxId = Math.max(...ids);
    try {
      const response = await markAllNotificationsReadRequest({ portal, maxId });
      if (response?.status === false) {
        return rejectWithValue(response.message || "Unable to mark the notifications as read.");
      }
      return { portal, maxId, viewedOn: new Date().toISOString() };
    } catch (error) {
      return rejectWithValue(error?.message || "Unable to mark the notifications as read.");
    }
  },
  {
    condition: (_, { getState }) => !getState().notifications.markingAll,
  },
);

const notificationSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(getNotifications.pending, (state, action) => {
        if (state.portal !== action.meta.arg) {
          state.items = [];
          state.unreadCount = 0;
        }
        state.portal = action.meta.arg;
        state.currentRequestId = action.meta.requestId;
        state.status = "loading";
        state.error = null;
      })
      .addCase(getNotifications.fulfilled, (state, action) => {
        if (state.currentRequestId !== action.meta.requestId) return;
        state.items = action.payload;
        state.status = "succeeded";
        state.currentRequestId = null;
        refreshUnreadCount(state);
      })
      .addCase(getNotifications.rejected, (state, action) => {
        if (action.meta.condition || state.currentRequestId !== action.meta.requestId) return;
        state.status = "failed";
        state.currentRequestId = null;
        state.error = action.payload || action.error.message;
      })
      .addCase(markNotificationRead.pending, (state, action) => {
        const { id, portal } = action.meta.arg;
        state.markingReadIds.push(`${portal}:${id}`);
        state.error = null;
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const { id, portal } = action.payload;
        const readKey = `${portal}:${id}`;
        state.markingReadIds = state.markingReadIds.filter((item) => item !== readKey);
        if (state.portal !== portal) return;
        const notification = state.items.find(
          (item) => String(item.ID ?? item.id) === String(id),
        );
        if (notification) {
          notification.VIEWED_ON = action.payload.viewedOn;
          refreshUnreadCount(state);
        }
      })
      .addCase(markNotificationRead.rejected, (state, action) => {
        const { id, portal } = action.meta.arg;
        const readKey = `${portal}:${id}`;
        state.markingReadIds = state.markingReadIds.filter((item) => item !== readKey);
        state.error = action.payload || action.error.message;
      })
      .addCase(markAllNotificationsRead.pending, (state) => {
        state.markingAll = true;
        state.error = null;
      })
      .addCase(markAllNotificationsRead.fulfilled, (state, action) => {
        state.markingAll = false;
        const { portal, maxId, viewedOn } = action.payload;
        if (state.portal !== portal || !viewedOn) return;
        state.items.forEach((item) => {
          if (isUnread(item) && Number(item.ID ?? item.id) <= maxId) item.VIEWED_ON = viewedOn;
        });
        refreshUnreadCount(state);
      })
      .addCase(markAllNotificationsRead.rejected, (state, action) => {
        if (action.meta.condition) return;
        state.markingAll = false;
        state.error = action.payload || action.error.message;
      });
  },
});

export default notificationSlice.reducer;