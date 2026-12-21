import { useEffect, useState, useRef } from "react";
import { getDashboardData } from "../../services/dashboardService";

import UpcomingBirthdays from "./widgets/UpcomingBirthdays";
import AttendanceLog from "./widgets/AttendanceLog";
import Attendance10Days from "./widgets/Last10DaysAttendance";
import ITRemarksAlert from "./widgets/ItRemarks";
import DashboardAlerts from "./widgets/DashboardAlerts";
import WorkLeaveTabs from "./widgets/WorkLeaveTabs";
import MeetingsWidget from "./widgets/MeetingsWidget";
import TeamAttendance from "./widgets/TeamAttendance";
import ApprovalsInbox from "./widgets/ApprovalsInbox";
import "../../assets/css/wideContentPages.css";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader"
import { handleError } from "../../../../shared/services/errorHandler";

const Dashboard = () => {
  const [data, setData] = useState(null);
  const [attendance10Days, setAttendance10Days] = useState([]);
  const [dashAccess, setDashAccess] = useState([]);

  const hasLoaded = useRef(false);

  useEffect(() => {
    if (hasLoaded.current) return;

    hasLoaded.current = true;

    const loadDashboard = async () => {
      try {
        const res = await getDashboardData();

        if (!res) return;

        setData(res);

        setDashAccess(
          Array.isArray(res.dashAccessData?.dashAccess)
            ? res.dashAccessData.dashAccess
            : []
        );

        // Load slow API separately
        if (res._last10Days) {
          const records = await res._last10Days;

          setAttendance10Days(
            Array.isArray(records) ? records : []
          );
        }
      } catch (err) {
        handleError(err, { context: "Load dashboard", fallback: "Unable to load the dashboard." });
        // Show the page (widgets empty) instead of "Loading dashboard..." forever.
        setData((prev) => prev || {
          dashAccessData: {}, attendanceLog: {}, workSummary: {}, leaveSummary: [],
          birthdays: {}, itRemarks: undefined, alerts: [], meetings: [],
        });
      }
    };

    loadDashboard();
  }, []);

  if (!data) {
    return (
      <div className="d-flex align-items-center justify-content-center vh-100">
        <div className="text-center">
          <SDLPageLoader />
          <div className="fw-semibold">
            Loading dashboard...
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* IT declaration remark from Accounts (popup; every employee, only when there is one) */}
      <ITRemarksAlert data={data.itRemarks} />

      <div className="eportal-wide-page dashboard-page">
        {/* Alerts for every employee: danger = IT declaration, info = meeting within the hour,
            warning = month end leave / outdoor duty reminder (dashboardAlerts.php) */}
        <DashboardAlerts alerts={data.alerts} />

        <div className="row g-3 align-items-stretch">
          {/* Requests waiting for my approval (hidden when there are none; loads on its own) */}
          {dashAccess.includes("approvals") && (
            <div className="col-lg-12 approvals-inbox-col">
              <ApprovalsInbox />
            </div>
          )}

          {/* Attendance */}
          {dashAccess.includes("tdyinout") && (
            <div className="col-lg-4 dashboard-top-col">
              <AttendanceLog
                initialData={data.attendanceLog}
              />
            </div>
          )}

          {/* Work Summary */}
          {dashAccess.includes("wdsum") && (
            <div className="col-lg-4 dashboard-top-col">
              <WorkLeaveTabs
                workData={data.workSummary}
                leaveData={
                  dashAccess.includes("ldsum")
                    ? data.leaveSummary
                    : []
                }
              />
            </div>
          )}

          {/* Meetings + Birthdays */}
          {(dashAccess.includes("meetings") ||
            dashAccess.includes("dyqts")) && (
            <div className="col-lg-4 d-flex flex-column gap-3 dashboard-top-col">
              <MeetingsWidget data={data.meetings} />

              {dashAccess.includes("dyqts") && (
                <UpcomingBirthdays
                  data={data.birthdays}
                />
              )}
            </div>
          )}

          {/* Last 10 Days Attendance */}
          {dashAccess.includes("10dyattd") && (
            <div className="col-lg-12">
              <Attendance10Days
                data={attendance10Days}
              />
            </div>
          )}

          {/* Team's monthly attendance (managers; loads on its own) */}
          {dashAccess.includes("teamattd") && (
            <div className="col-lg-12">
              <TeamAttendance />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default Dashboard;
