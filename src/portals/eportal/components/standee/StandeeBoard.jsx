import { useEffect, useState } from "react";
import welcomeImg from "./images/standee-welcome.jpg";
import backgroundImg from "./images/standee-background.jpg";
import birthdayImg from "./images/standee-birthday.jpg";
import logoImg from "./images/standee-logo.png";
import "./standeeBoard.css";

/*
 * Reception board (digital standee), the old myspace/standee.php at the same address.
 * Public page on a screen without a login or keyboard: it must recover by itself.
 * Slides: welcome, conference bookings, birthdays, visitors, standee images.
 */
const API = `${String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "")}/eportal/standee`;
const SLIDE_MS = 6000;
const REFRESH_MS = 60 * 1000;
const RELOAD_MS = 60 * 60 * 1000; // picks up a new version of the page after a deploy
const MAX_FAILURES = 5; // then old bookings and visitors are no longer shown
const FONTS = "https://fonts.googleapis.com/css2?family=Anton&family=Pattaya&display=swap";
const EMPTY = { conferences: [], birthdays: [], visitors: [], images: [] };

const Logo = () => <img src={logoImg} className="standee-logo" alt="Shree Dhootapapeshwar" />;

const ConferenceSlide = ({ rows }) => (
  <>
    <img src={backgroundImg} className="standee-bg" alt="" />
    <div className="standee-caption">
      <Logo />
      {rows.length === 1 ? (
        <div className="standee-meeting">
          {rows[0].FACILITY} <span>{rows[0].ROOM}</span>
          <br />
          <span>{rows[0].MEETING_OF}</span> {rows[0].MEETING_TYPE} Meeting
          <br />
          {rows[0].FROM_TIME} to {rows[0].TO_TIME} hrs
        </div>
      ) : (
        <table className="standee-meetings">
          <thead>
            <tr>
              <th>Room</th>
              <th>Meeting</th>
              <th>Timing</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.ROOM}-${r.FROM_TIME}`}>
                <td>{r.ROOM}</td>
                <td>{r.MEETING_OF}</td>
                <td className="standee-time">
                  {r.FROM_TIME} - {r.TO_TIME}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  </>
);

const BirthdaySlide = ({ name }) => (
  <>
    <img src={birthdayImg} className="standee-bg" alt="Happy Birthday" />
    <div className="standee-birthday">{name}</div>
  </>
);

const VisitorSlide = ({ visitor }) => (
  <>
    <img src={backgroundImg} className="standee-bg" alt="" />
    <div className="standee-caption">
      <Logo />
      <div className="standee-welcome">Welcome</div>
      <div className="standee-visitor">{visitor.NAME}</div>
      {visitor.DESCR && <div className="standee-company">({visitor.DESCR})</div>}
    </div>
  </>
);

const buildSlides = ({ conferences, birthdays, visitors, images }, brokenImages) => [
  { key: "welcome", content: <img src={welcomeImg} className="standee-bg" alt="Welcome" /> },
  ...(conferences.length ? [{ key: "conference", content: <ConferenceSlide rows={conferences} /> }] : []),
  ...birthdays.map((b, i) => ({ key: `birthday-${i}`, content: <BirthdaySlide name={b.NAME} /> })),
  ...visitors.map((v, i) => ({ key: `visitor-${i}`, content: <VisitorSlide visitor={v} /> })),
  ...images
    .map((img) => ({ ...img, url: `${API}/image.php?id=${encodeURIComponent(img.ID)}&v=${encodeURIComponent(img.VERSION)}` }))
    .filter((img) => !brokenImages.includes(img.url))
    .map((img) => ({ key: `image-${img.ID}`, imageUrl: img.url, alt: img.DESCR })),
];

const StandeeBoard = () => {
  const [board, setBoard] = useState(EMPTY);
  const [brokenImages, setBrokenImages] = useState([]);
  const [step, setStep] = useState(0);

  useEffect(() => {
    let active = true;
    let failures = 0;
    const openedAt = Date.now();

    // Plain fetch, not the portal API helper: no session, so no login redirects.
    const load = async () => {
      try {
        const res = await fetch(`${API}/board.php`, { credentials: "omit", cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json?.status) throw new Error(json?.message || "Board not loaded");
        if (!active) return;
        failures = 0;
        // Only while the server answers: an offline reload would leave a browser error page.
        if (Date.now() - openedAt > RELOAD_MS) {
          window.location.reload();
          return;
        }
        setBoard({ ...EMPTY, ...json.data });
      } catch {
        failures += 1;
        if (active && failures >= MAX_FAILURES) setBoard(EMPTY);
      }
    };

    load();
    const refresh = setInterval(load, REFRESH_MS);
    const rotate = setInterval(() => setStep((s) => s + 1), SLIDE_MS);
    document.title = "Standee";
    return () => {
      active = false;
      clearInterval(refresh);
      clearInterval(rotate);
    };
  }, []);

  const slides = buildSlides(board, brokenImages);
  const current = step % slides.length;

  // Every slide stays in the page (hidden), so its images are ready when its turn comes.
  return (
    <main className="standee">
      <link rel="stylesheet" href={FONTS} />
      {slides.map((slide, i) => (
        <section key={slide.key} className={`standee-slide${i === current ? " is-active" : ""}`}>
          {slide.imageUrl ? (
            <img
              src={slide.imageUrl}
              className="standee-bg"
              alt={slide.alt || ""}
              onError={() => setBrokenImages((b) => [...b, slide.imageUrl])}
            />
          ) : (
            slide.content
          )}
        </section>
      ))}
    </main>
  );
};

export default StandeeBoard;
