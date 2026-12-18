const $ = (q) => document.querySelector(q);
const paths = {
  logo: "M1 25h8L16 8l10 31 10-24h9 M32 6l9-5-3 7h6L32 20l3-9h-6Z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  sun: "M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  moon: "M21 14A9.5 9.5 0 0 1 10 3a9 9 0 1 0 11 11",
  phone: "M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 18h2",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  tick: "M4 12l5 5L20 6",
  chart: "M3 21V3m0 18h18M7 15l5-6 4 3 5-7",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 6 0 0 1 16 0v2",
  bolt: "M14 2 4 14h7l-1 8 10-13h-7z",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 ' +
  (k === "logo" ? "48 44" : "24 24") +
  '" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="' +
  (k === "logo" ? 3 : 1.7) +
  '"><path d="' +
  paths[k] +
  '"/></svg>';
const brand = icon("logo") + "<span>rajscalper<span>88</span></span>";
document.querySelectorAll(".brand").forEach((x) => (x.innerHTML = brand));
let light = false;
try {
  light = localStorage.getItem("r88-theme") === "light";
} catch {}
function theme() {
  document.body.classList.toggle("light", light);
  $("#theme").innerHTML = icon(light ? "moon" : "sun");
  $("#theme").title = light ? "Dark mode" : "Light mode";
}
theme();
function splash() {
  $("#splash").classList.remove("hidden");
  setTimeout(() => $("#splash").classList.add("hidden"), 1000);
}
splash();
function chart() {
  const series = [
    135, 139, 121, 125, 108, 91, 111, 106, 132, 126, 119, 98, 80, 71, 82, 101,
    113, 99, 109, 91, 79, 92, 88, 67, 51, 70, 85, 76, 54, 61, 46, 36, 44, 27,
  ];
  let svg =
    '<svg role="img" aria-label="Illustration of a price chart with entry and target levels" viewBox="0 0 580 260"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--green)" stop-opacity=".17"/><stop offset="1" stop-color="var(--green)" stop-opacity="0"/></linearGradient></defs>';
  for (let x = 20; x < 550; x += 48)
    svg += '<path stroke="var(--muted)" opacity=".1" d="M' + x + ' 16v218"/>';
  for (let y = 30; y <= 230; y += 40)
    svg += '<path stroke="var(--muted)" opacity=".12" d="M20 ' + y + 'h530"/>';
  const pts = series.map((v, i) => [22 + i * 13.5, v * 1.26 + 8]);
  const line = pts
    .map(([x, y], i) => [
      x,
      pts.slice(Math.max(0, i - 5), i + 1).reduce((a, b) => a + b[1], 0) /
        Math.min(i + 1, 6) +
        19,
    ])
    .map((p) => p.join(","))
    .join(" ");
  svg +=
    '<polygon points="22,240 ' +
    line +
    ' 467,240" fill="url(#fill)"/><polyline points="' +
    line +
    '" fill="none" stroke="var(--green)" stroke-width="2" opacity=".65"/>';
  pts.forEach(([x, y], i) => {
    let prev = pts[i - 1]?.[1] || y + 8,
      col = y < prev ? "var(--green)" : "var(--red)",
      top = Math.min(y, prev),
      h = Math.max(Math.abs(y - prev), 3);
    svg +=
      '<g fill="' +
      col +
      '"><rect opacity=".24" x="' +
      (x - 4) +
      '" width="8" height="' +
      (8 + h) +
      '" y="' +
      (225 - h) +
      '"/><rect x="' +
      (x - 4) +
      '" y="' +
      top +
      '" width="8" height="' +
      h +
      '" rx="1.6"/><path stroke="' +
      col +
      '" stroke-width="1.5" d="M' +
      x +
      " " +
      (top - 6 - (i % 5)) +
      "v" +
      (h + 13 + (i % 7)) +
      '"/></g>';
  });
  for (const [y, txt, col] of [
    [42, "Target", "var(--green)"],
    [116, "Entry", "var(--muted)"],
    [171, "Stop loss", "var(--red)"],
  ])
    svg +=
      '<path stroke="' +
      col +
      '" opacity=".65" stroke-dasharray="4 5" d="M20 ' +
      y +
      'h459"/><rect x="482" width="78" rx="7" height="27" y="' +
      (y - 14) +
      '" fill="' +
      col +
      '" opacity=".13"/><text x="521" text-anchor="middle" y="' +
      (y + 4) +
      '" font-size="13" font-weight="600" fill="' +
      col +
      '">' +
      txt +
      "</text>";
  return '<div class="graphic">' + svg + "</svg></div>";
}
const story =
  '<section class="story"><div class="eyebrow">Trading community</div><h1>See the setup.<br><span class="accent">Know the levels.</span></h1><p class="lede">Follow chart setups, entry zones and target updates from your trading groups in one place.</p>' +
  chart() +
  '<div class="caption">Illustrative chart · 5 min<button class="accent" data-act="wizard">Take the tour ' +
  icon("arrow") +
  "</button></div></section>";
const steps = [
  [
    "What’s your trading style?",
    "Choose a starting view. You can change it later.",
    ["Scalping", "Intraday", "Swing trading"],
    [
      "Short setups on minute charts",
      "Setups within a single session",
      "Multiple days per setup",
    ],
  ],
  [
    "Choose a market",
    "Pick the group you want to explore first.",
    ["NIFTY 50", "BANKNIFTY", "Gold"],
    ["Index setups", "Banking index setups", "Commodity setups"],
  ],
  [
    "Choose your appearance",
    "Preview your workspace in light or dark mode.",
    ["Dark", "Light"],
    [
      "Deep navy with mint highlights",
      "Bright surfaces with deep green accents",
    ],
  ],
];
let page = "login",
  step = 0,
  prefs = [0, 0, +light],
  reg = false,
  tab = 0,
  previous = "",
  selected = 0,
  phone = "",
  name = "",
  timer = 0;
const btn = (act, txt, cls = "") =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  act +
  '">' +
  txt +
  "</button>";
const primary = (act, txt) => btn(act, txt + icon("arrow"), "primary");
const back = (act) => btn(act, icon("back") + "Back", "back");
const esc = (s) => s.replace(/[&<>"']/g, (k) => "&#" + k.charCodeAt(0) + ";");
function auth() {
  return (
    "<h2>" +
    (reg ? "Create your account" : "Welcome back") +
    "</h2><p>" +
    (reg
      ? "Set up your member profile with your mobile number."
      : "Log in to access your signals and groups.") +
    '</p><div class="tabs">' +
    btn("login", "Log in", !reg ? "selected" : "") +
    btn("register", "Register", reg ? "selected" : "") +
    '</div><form id="auth" novalidate>' +
    (reg
      ? '<label for="name">Display name</label><div class="input">' +
        icon("user") +
        '<input id="name" maxlength="60" autocomplete="off" placeholder="Your name" value="' +
        esc(name) +
        '"></div>'
      : "") +
    '<label for="phone">Mobile number</label><div class="input">' +
    icon("phone") +
    '<span class="prefix">+91</span><input id="phone" inputmode="numeric" maxlength="12" placeholder="10 digits" autocomplete="off" value="' +
    phone +
    '"></div><div class="error" role="alert"></div><button type="submit" class="primary">' +
    (reg ? "Register with OTP" : "Continue with OTP") +
    icon("arrow") +
    '</button></form><div class="sub">' +
    icon("lock") +
    'Practice mode · No SMS will be sent</div><div class="divider">OR</div>' +
    btn("demo", icon("grid") + "Explore demo workspace", "line wide") +
    '<div class="sub">' +
    (reg
      ? "Already registered? " + btn("login", "Log in", "accent")
      : "New here? " + btn("wizard", "Start guided setup", "accent")) +
    "</div>"
  );
}
function wizard() {
  const [title, desc, options, details] = steps[step];
  return (
    '<div class="between"><span class="tag">Step ' +
    (step + 1) +
    " of 3</span>" +
    btn("login", "Skip", "muted") +
    '</div><div class="progress">' +
    steps
      .map((s, i) => '<i class="' + (i <= step ? "filled" : "") + '"></i>')
      .join("") +
    "</div><h2>" +
    title +
    "</h2><p>" +
    desc +
    "</p>" +
    options
      .map((o, i) =>
        btn(
          "pick" + i,
          icon(
            step === 2 ? (i ? "sun" : "moon") : ["bolt", "clock", "chart"][i],
          ) +
            "<span>" +
            o +
            "<small>" +
            details[i] +
            "</small></span>" +
            (i === prefs[step] ? icon("tick") : ""),
          "choice " + (i === prefs[step] ? "selected" : ""),
        ),
      )
      .join("") +
    primary("next", step === 2 ? "Continue to registration" : "Continue") +
    '<div class="sub">' +
    btn("prev", "Back") +
    "</div>"
  );
}
function verify() {
  return (
    back(reg ? "register" : "login") +
    "<h2>Verify your number</h2><p>Practice verification for +91 ••••••" +
    phone.slice(-4) +
    '</p><div class="notice">Demo code <strong>246810</strong> · No account will be created.</div><form id="otp"><label for="pin">Six-digit code</label><div class="input">' +
    icon("lock") +
    '<input id="pin" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="off" style="letter-spacing:8px"></div><div class="error" role="alert"></div><button class="primary">Open demo workspace ' +
    icon("arrow") +
    '</button></form><div class="sub">' +
    btn("resend", "Reset practice code", "accent") +
    "</div>"
  );
}
function workspace() {
  let market = steps[1][2][selected],
    style = steps[0][2][prefs[0]],
    levels = [
      [24080, 23980, 24150, 24220],
      [52050, 51850, 52125, 52250],
      [3320, 3300, 3340, 3360],
    ][selected];
  return (
    '<section class="demo"><div class="between"><div><div class="tag">Demo · Sample data</div><h2>' +
    (name ? "Welcome, " + esc(name) : "Member workspace") +
    "</h2></div>" +
    btn("wizard", "Edit preferences", "line") +
    '</div><div class="tabs">' +
    ["Signals", "Groups", "Profile"]
      .map((s, i) => btn("tab" + i, s, tab === i ? "selected" : ""))
      .join("") +
    "</div>" +
    (tab === 0
      ? '<div class="cards"><article class="box"><div class="tag">' +
        style +
        " · Example</div><h3>" +
        market +
        " setup</h3>" +
        chart() +
        '</article><article class="box"><h3>Setup levels</h3><div class="levels">' +
        levels
          .map(
            (x, i) =>
              "<div><small>" +
              ["Entry", "Stop loss", "Target 1", "Target 2"][i] +
              "</small><strong>" +
              x.toLocaleString("en-IN") +
              "</strong></div>",
          )
          .join("") +
        '</div><div class="notice">Illustrative prices only. This demo does not provide live quotes or place trades.</div>' +
        btn("tab1", "Browse groups " + icon("arrow"), "line") +
        "</article></div>"
      : tab === 1
        ? '<div class="cards">' +
          ["VIP Scalpers", "BankNifty Intraday", "Gold Swing"]
            .map(
              (g, i) =>
                '<article class="box"><div class="tag">Sample group</div><h3>' +
                g +
                "</h3><p>" +
                steps[1][2][i] +
                " · Admin broadcasts</p>" +
                btn("market" + i, "View sample setup", "line") +
                "</article>",
            )
            .join("") +
          "</div>"
        : '<div class="box"><h3>' +
          esc(name || "Guest") +
          "</h3><p>" +
          style +
          " · " +
          market +
          "</p><p>Practice account. Your name and phone number are cleared on exit.</p>" +
          btn("exit", "Exit demo", "line") +
          "</div>") +
    "</section>"
  );
}
function render() {
  const demo = page === "demo",
    nav = $("#nav");
  nav.dataset.act = demo ? "exit" : page === "login" ? "wizard" : "login";
  nav.innerHTML = demo
    ? "Exit demo"
    : page === "login"
      ? "Get started " + icon("arrow")
      : "Log in";
  const m = $("#main");
  m.className = demo ? "" : "hero";
  m.innerHTML = demo
    ? workspace()
    : story +
      '<section class="panel">' +
      (page === "help"
        ? back("return") +
          '<h2>Help & privacy</h2><p>This local preview needs no account. Use any ten digits and the displayed practice code, or open the demo directly.</p><div class="notice">Form entries stay in memory on this page. Only the theme is saved locally. No SMS, payments or live signals are enabled.</div>' +
          primary("demo", "Explore demo")
        : page === "wizard"
          ? wizard()
          : page === "verify"
            ? verify()
            : auth()) +
      "</section>";
}
function change(next) {
  page = next;
  render();
  window.scrollTo(0, 0);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const a = b.dataset.act,
    n = Number(a.slice(-1));
  if (a === "theme") {
    light = !light;
    prefs[2] = +light;
    theme();
    try {
      localStorage.setItem("r88-theme", light ? "light" : "dark");
    } catch {}
    if (page === "wizard") render();
    return;
  }
  if (a === "help") {
    if (page !== "help") previous = page;
    return change("help");
  }
  if (a === "return") return change(previous || "login");
  if (a === "wizard") {
    step = 0;
    return change("wizard");
  }
  if (a === "home" || a === "exit") {
    phone = name = "";
    tab = 0;
    reg = false;
    if (a === "home") splash();
    return change("login");
  }
  if (a === "login" || a === "register") {
    reg = a === "register";
    return change(a);
  }
  if (a.startsWith("pick")) {
    prefs[step] = n;
    if (step === 2 && +light !== n) $("#theme").click();
    return render();
  }
  if (a === "prev") {
    if (step === 0) return change("login");
    step--;
    return render();
  }
  if (a === "next") {
    if (step === 2) {
      selected = prefs[1];
      reg = true;
      return change("register");
    }
    step++;
    return render();
  }
  if (a === "resend") {
    $("#pin").value = "";
    $(".error").textContent = "Practice code reset. Enter 246810.";
    return;
  }
  if (a === "demo") {
    selected = prefs[1];
    tab = 0;
    return change("demo");
  }
  if (a.startsWith("tab")) {
    tab = n;
    return render();
  }
  if (a.startsWith("market")) {
    selected = n;
    tab = 0;
    return render();
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "auth") {
    name = reg ? $("#name").value.trim() : "";
    phone = $("#phone").value.replace(/\D/g, "");
    if (reg && name.length < 2) {
      $(".error").textContent = "Enter at least two characters for your name.";
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      $(".error").textContent = "Enter a 10-digit mobile number.";
      return;
    }
    change("verify");
  } else if ($("#pin").value === "246810") {
    tab = 0;
    selected = prefs[1];
    change("demo");
  } else
    $(".error").textContent = "Use the six-digit practice code shown above.";
});
render();

