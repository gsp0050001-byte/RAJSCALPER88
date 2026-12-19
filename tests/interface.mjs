import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Execute the shipped hooks with a deterministic clock and native API stubs.
function load(path, modules, now = () => 0) {
  const source = readFileSync(path, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const exports = {};
  runInNewContext(js, {
    exports,
    process: { env: modules.env || {} },
    require: (key) => modules[key] || {},
    performance: { now },
    fetch: modules.fetch,
  });
  return exports;
}
test("Back closes layers first and only exits on two main-screen presses within 2 seconds", () => {
  let time = 0,
    exited = 0,
    closed = 0,
    previous = 0,
    toast = "",
    pause;
  const hooks = load(
    "src/hooks/navigation.ts",
    {
      react: { useRef: (current) => ({ current }), useEffect: (fn) => fn() },
      "react-native": {
        BackHandler: {
          addEventListener() {},
          exitApp() {
            exited++;
          },
        },
        AppState: {
          addEventListener(_, f) {
            pause = f;
          },
        },
        ToastAndroid: {
          show(s) {
            toast = s;
          },
        },
      },
    },
    () => time,
  );
  const detail = hooks.useScreenBack(false, "Settings", () => previous++);
  detail();
  detail();
  assert.equal(previous, 2);
  assert.equal(toast, "");
  const back = hooks.useScreenBack(true, "Dashboard", () => {
    throw Error("unexpected navigation");
  });
  back();
  assert.equal(toast, "Press back again to exit.");
  time = 2000;
  back();
  assert.equal(exited, 0);
  time = 3999;
  back();
  assert.equal(exited, 1);
  back();
  pause();
  back();
  assert.equal(exited, 1);
  hooks.useLayer(true, () => closed++);
  back();
  assert.equal(closed, 1);
  assert.equal(exited, 1);
});
function lum(hex) {
  let v = hex.slice(1);
  if (v.length === 3) v = [...v].map((x) => x + x).join("");
  const rgb = v
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
for (const mode of ["Light", "Dark"])
  test(mode + " palette text and control contrast", () => {
    const { usePalette } = load("src/components/ui.tsx", {
      zustand: { create: () => (selector) => selector({ mode }) },
      "react-native": { useColorScheme: () => null },
    });
    const palette = usePalette();
    function contrast(a, b, min) {
      const x = lum(palette[a]),
        y = lum(palette[b]);
      assert.ok(
        (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) >= min,
        a + " on " + b,
      );
    }
    for (const surface of ["card", "bg"]) {
      for (const color of ["text", "muted", "green", "gold", "red"])
        contrast(color, surface, 4.5);
      contrast("outline", surface, 3);
    }
    contrast("ink", "green", 4.5);
  });

test("Group pricing parses exact paise and previews final prices", () => {
  const { prices, paise } = load("src/services/pricing.ts", {});
  assert.equal(paise("0.01"), 1);
  assert.equal(paise("100.1"), 10010);
  assert.equal(prices("100.00", "75").discount_percent, 25);
  assert.equal(prices("3", "2").discount_percent, 33.33);
  assert.equal(prices("100", "0").discount_percent, 100);
  assert.equal(prices("0", "0").discount_percent, 0);
  assert.equal(prices("100", "").discount_price, null);
  assert.throws(() => prices("10", "10.01"), /exceed/);
  for (const x of ["", "-1", "1.005", "1e5", "1,22", "1000000000"])
    assert.equal(paise(x), null);
});

test("Android notification registration, rotation, tap routing and logout", async () => {
  const stored = new Map(),
    calls = [],
    opened = [];
  let token = "first",
    rotate,
    tap;
  const notifications = {
    AndroidImportance: { HIGH: 4 },
    setNotificationHandler() {},
    setNotificationChannelAsync: async () => {},
    getPermissionsAsync: async () => ({ granted: true }),
    requestPermissionsAsync: async () => ({ granted: true }),
    getDevicePushTokenAsync: async () => ({ data: token, type: "android" }),
    addPushTokenListener(fn) {
      rotate = fn;
      return {
        remove() {
          rotate = null;
        },
      };
    },
    addNotificationResponseReceivedListener(fn) {
      tap = fn;
      return {
        remove() {
          tap = null;
        },
      };
    },
    getLastNotificationResponseAsync: async () => null,
    clearLastNotificationResponseAsync: async () => {},
  };
  const db = {
    from: () => db,
    select: () => db,
    eq: () => db,
    single: async () => ({ data: { alerts: true } }),
    rpc: (name, args) => calls.push([name, args.device, !!args.remove]),
  };
  const push = load("src/services/push.ts", {
    "expo-notifications": notifications,
    "expo-secure-store": {
      getItem: (k) => stored.get(k),
      getItemAsync: async (k) => stored.get(k),
      setItemAsync: async (k, v) => stored.set(k, v),
      deleteItemAsync: async (k) => stored.delete(k),
    },
    "./db": { db, result: async (x) => x },
  });
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  const stop = push.observeNotifications("test", (id, alertId) =>
    opened.push([id, alertId]),
  );
  await tick();
  token = "second";
  rotate({ data: token, type: "android" });
  await tick();
  assert.equal(stored.get("push-device"), "second");
  tap({
    notification: {
      request: { content: { data: { screen: "inbox", postId: "private" } } },
    },
  });
  const nested = {
    notification: {
      request: {
        identifier: "retry",
        content: {
          data: {
            body: JSON.stringify({
              screen: "inbox",
              postId: "retry-post",
              notificationId: "specific",
            }),
          },
        },
      },
    },
  };
  tap(nested);
  tap(nested);
  tap({
    notification: {
      request: {
        identifier: "native",
        content: { data: {} },
        trigger: {
          type: "push",
          remoteMessage: { data: { screen: "inbox", postId: "native-post" } },
        },
      },
    },
  });
  tap({
    notification: {
      request: {
        identifier: "other",
        content: { data: { screen: "other", postId: "ignore" } },
      },
    },
  });
  assert.deepEqual(opened, [
    ["private", undefined],
    ["retry-post", "specific"],
    ["native-post", undefined],
  ]);
  stop();
  await push.register(false);
  assert.equal(stored.size, 0);
  assert.deepEqual(calls, [
    ["register_device", "first", false],
    ["register_device", "first", true],
    ["register_device", "second", false],
    ["register_device", "second", true],
  ]);
});

test("Reads use the account and notification ID and never clear ambiguous legacy posts", async () => {
  const updates = [];
  let matches = [];
  const db = {
    from(name) {
      assert.equal(name, "notifications");
      const filters = {};
      return {
        select() {
          return this;
        },
        eq(k, v) {
          filters[k] = v;
          return this;
        },
        limit() {
          return matches;
        },
        update(value) {
          assert.equal(value.seen, true);
          updates.push(filters);
          return this;
        },
      };
    },
  };
  const { markOpened } = load("src/hooks/notificationReads.ts", {
    "../services/db": { db, result: async (q) => q },
  });
  await markOpened("test", { id: "a", postId: "same" });
  matches = [{ id: "a" }, { id: "b" }];
  await markOpened("test", { postId: "same" });
  matches = [{ id: "c" }];
  await markOpened("test", { postId: "legacy" });
  assert.deepEqual(updates, [
    { user_id: "test", id: "a", seen: false },
    { user_id: "test", id: "c", seen: false },
  ]);
});

test("First installation, skip, registration, password checks, recovery request and login", async () => {
  const store = new Map(),
    calls = [];
  let i = 0,
    slots = [];
  const jsx = (type, props) => ({ type, props });
  const modules = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useEffect: () => {},
      useRef: () => ({ current: null }),
      useState: (value) => {
        const k = i++;
        if (!(k in slots))
          slots[k] = typeof value === "function" ? value() : value;
        return [
          slots[k],
          (v) => {
            slots[k] = v;
          },
        ];
      },
    },
    "expo-secure-store": {
      getItem: (k) => store.get(k),
      setItem: (k, v) => store.set(k, v),
    },
    "react-native": { Keyboard: { dismiss() {} }, TextInput: "input" },
    "../components/ui": {
      usePrefs: () => ({ mode: "Dark" }),
      usePalette: () => ({ dark: true }),
    },
    "../hooks/navigation": { useScreenBack() {} },
    "../services/authLinks": load("src/services/authLinks.ts", {}),
    "../services/db": {
      configured: true,
      googleEnabled: async () => false,
      rememberSession: (v) => calls.push(v),
      db: {
        auth: {
          signUp: async (x) => {
            calls.push(x.options.emailRedirectTo, x.options.data.display_name);
            return { data: { session: null } };
          },
          signInWithPassword: async (x) => {
            calls.push(x.email);
            return { data: { session: {} } };
          },
          resetPasswordForEmail: async (_, o) => {
            calls.push(o.redirectTo);
            return {};
          },
        },
      },
    },
    "./welcome": { Wizard: "wizard" },
  };
  const { Login } = load("src/features/access.tsx", modules);
  function render() {
    i = 0;
    const nodes = [];
    function visit(n) {
      if (Array.isArray(n)) n.forEach(visit);
      else if (n?.props) {
        nodes.push(n);
        visit(n.props.children);
      }
    }
    visit(Login());
    return nodes;
  }
  const find = (fn) => render().find((x) => fn(x.props, x.type))?.props;
  const wizard = () => find((_, type) => type === "wizard");
  assert.equal(wizard().step, 0);
  wizard().jump(4);
  wizard().finish();
  slots = [];
  assert.equal(wizard(), undefined);
  store.clear();
  slots = [];
  wizard().finish();
  const fill = (k, v) =>
    find((p, t) => t === "input" && p.accessibilityLabel === k).onChangeText(v);
  const submit = () => find((p) => p.testID?.startsWith("submit-")).onPress();
  find(
    (p) => p.accessibilityRole === "tab" && !p.accessibilityState.selected,
  ).onPress();
  fill("Your name", "Test member");
  fill("Email", "bad");
  await submit();
  assert.ok(find((p) => p.children === "Enter a valid email address."));
  fill("Email", "test@example.org");
  fill("Password", "test-pass1");
  fill("Confirm password", "other");
  await submit();
  assert.ok(find((p) => p.children === "The passwords do not match."));
  assert.equal(calls.length, 0);
  fill("Confirm password", "test-pass1");
  await submit();
  assert.deepEqual(calls.slice(-2), ["rajscalper88:///verify", "Test member"]);
  await find((p) => p.label === "Forgot password?").on();
  assert.equal(calls.at(-1), "rajscalper88:///reset");
  find((p) => p.accessibilityRole === "checkbox").onPress();
  fill("Password", "test-pass1");
  await submit();
  assert.deepEqual(calls.slice(-2), [false, "test@example.org"]);
});

test("Wizard moves forward and backward, applies a theme and handles notification deferral", async () => {
  const jsx = (type, props) => ({ type, props });
  let step = 0,
    done = false,
    mode = "System",
    asked = 0;
  const { Wizard, ThemeOptions } = load("src/features/welcome.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: { useState: (x) => [x, () => {}], useEffect() {} },
    "../components/ui": {
      usePalette: () => ({}),
      usePrefs: () => ({ mode, set: (v) => (mode = v) }),
    },
    "../services/push": {
      requestAlerts: async () => {
        asked++;
        return false;
      },
    },
  });
  const nodes = (n) =>
    Array.isArray(n)
      ? n.flatMap(nodes)
      : n?.props
        ? [n.props, ...nodes(n.props.children)]
        : [];
  const screen = () =>
    nodes(
      Wizard({ step, jump: (v) => (step = v), finish: () => (done = true) }),
    );
  const tap = (label) =>
    screen()
      .find((p) => p.label?.startsWith(label))
      .on();
  tap("Next");
  tap("Next");
  assert.equal(step, 2);
  nodes(ThemeOptions())
    .filter((p) => p.accessibilityRole === "radio")[1]
    .onPress();
  assert.equal(mode, "Dark");
  tap("Next");
  tap("Not now");
  assert.equal(asked, 0);
  assert.equal(step, 4);
  tap("Back");
  await tap("Enable notifications");
  assert.equal(asked, 1);
  tap("Get Started");
  assert.equal(done, true);
});

test("Profile renders live memberships and independent device and account states", () => {
  const jsx = (type, props) => ({ type, props });
  const tables = {
    profiles: [
      {
        id: "member",
        name: "Test member",
        email: "test@example.org",
        alerts: true,
      },
    ],
    subscriptions: [
      {
        id: "term",
        user_id: "member",
        starts: new Date(Date.now() - 1000).toISOString(),
        expires: new Date(Date.now() + 86400000 * 4).toISOString(),
        plan_options: {
          title: "Test term",
          group_id: "g",
          groups: { name: "Test room" },
        },
      },
    ],
  };
  const { Profile } = load("src/features/members.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: { useState: (x) => [x, () => {}] },
    "@tanstack/react-query": {
      useQuery: () => ({ data: { registered: false, allowed: true } }),
    },
    "../components/ui": { usePalette: () => ({}) },
    "../hooks/navigation": { useLayer() {} },
    "../hooks/data": {
      useRows: (key) => ({ rows: tables[key] }),
      useFields: () => ({}),
    },
    "./groups": {
      useCatalog: () => ({
        rows: [{ id: "g", name: "Test room", member: true }],
      }),
    },
  });
  let opened;
  const content = Profile({
    uid: "member",
    plans: () => {},
    open: (g) => (opened = g),
  });
  const nodes = (n) =>
    Array.isArray(n)
      ? n.flatMap(nodes)
      : n?.props
        ? [n.props, ...nodes(n.props.children)]
        : [];
  const text = JSON.stringify(content);
  assert.match(text, /Test term/);
  assert.match(text, /4 days left/);
  assert.match(text, /Phone registered"," · ","No/);
  nodes(content)
    .find((p) => p.label?.startsWith("Test room"))
    .on();
  assert.equal(opened, "g");
});

function recoveryHarness(code) {
  const slots = [],
    calls = [];
  let cursor = 0;
  const jsx = (type, props) => ({ type, props });
  const auth = {
    async exchangeCodeForSession(value) {
      calls.push("exchange");
      return value === "valid"
        ? { data: { session: {} } }
        : { error: {}, data: { session: null } };
    },
    async updateUser() {
      calls.push("update");
      return { error: null };
    },
  };
  const Reset = load("src/app/reset.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useState(initial) {
        const i = cursor++;
        slots[i] ??= initial;
        return [slots[i], (value) => (slots[i] = value)];
      },
      useRef(initial) {
        const i = cursor++;
        return (slots[i] ??= { current: initial });
      },
      useEffect(fn) {
        fn();
      },
    },
    "expo-router": {
      useRouter: () => ({ replace: (path) => calls.push(path) }),
      useLocalSearchParams: () => ({ code }),
    },
    "../components/ui": { usePalette: () => ({}) },
    "../services/db": { db: { auth } },
  }).default;
  const collect = (node) =>
    Array.isArray(node)
      ? node.flatMap(collect)
      : node?.props
        ? [node.props, ...collect(node.props.children)]
        : [];
  function render() {
    cursor = 0;
    return collect(Reset());
  }
  render();
  return {
    calls,
    render,
    control: (label) => render().find((x) => x.label === label),
  };
}
test("Recovery rejects absent and expired links without changing credentials", async () => {
  for (const code of [undefined, "expired"]) {
    const h = recoveryHarness(code);
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(
      h.render().some((x) => String(x.children).includes("invalid or expired")),
    );
    assert.equal(h.control("Save password"), undefined);
    assert.deepEqual(h.calls, code ? ["exchange"] : []);
  }
});
test("Recovery exchanges once, rejects invalid input, saves matching passwords and returns home", async () => {
  const h = recoveryHarness("valid");
  await new Promise((resolve) => setImmediate(resolve));
  const fill = (a, b) => {
    h.control("New password").on(a);
    h.control("Confirm new password").on(b);
  };
  for (const pair of [
    ["short", "short"],
    ["long-enough", "different"],
  ]) {
    fill(...pair);
    await assert.rejects(h.control("Save password").on(), /eight characters/);
  }
  assert.deepEqual(h.calls, ["exchange"]);
  fill("test-only-password", "test-only-password");
  await h.control("Save password").on();
  assert.equal(h.control("New password"), undefined);
  h.control("Continue").on();
  assert.deepEqual(h.calls, ["exchange", "update", "/"]);
});

test("Callback destinations stay isolated and reject invalid or ambiguous links", () => {
  const { redirects, callbackCode } = load("src/services/authLinks.ts", {});
  const dev = load("src/services/authLinks.ts", {
    env: { EXPO_PUBLIC_APP_ENV: "development" },
  });
  for (const route of ["reset", "verify", "oauth"]) {
    assert.equal(redirects[route], "rajscalper88:///" + route);
    assert.equal(dev.redirects[route], "rajscalper88-dev:///" + route);
  }
  for (const p of [
    {},
    { code: " " },
    { code: ["a", "b"] },
    { code: "a", error_code: "otp_expired" },
    { error: "access_denied" },
    { access_token: "untrusted" },
  ])
    assert.equal(callbackCode(p), null);
  assert.equal(callbackCode({ code: "one" }), "one");
});
test("Only a successful PKCE exchange with a confirmed user shows success", async () => {
  const { confirmLink } = load("src/features/authCallback.tsx", {
    "../services/db": {
      db: {
        auth: {
          async exchangeCodeForSession(code) {
            if (code === "offline") throw Error();
            if (code === "expired") return { error: true };
            return {
              data: {
                session: {
                  user: {
                    email_confirmed_at:
                      code === "confirmed" ? "2026-01-01" : null,
                  },
                },
              },
            };
          },
        },
      },
    },
  });
  for (const value of ["expired", "offline", "unconfirmed"])
    assert.equal(await confirmLink(value), false);
  assert.equal(await confirmLink("confirmed"), true);
});

test("Media fits portrait, square, screenshot and 4K chart without distortion", () => {
  const { fit, transform, initial } = load("src/services/media.ts", {}),
    center = { x: 0, y: 0 };
  for (const [w, h] of [
    [3840, 2160],
    [1024, 1536],
    [1024, 1024],
    [1080, 2460],
    [9000, 450],
  ]) {
    for (const [width, height] of [
      [360, 680],
      [740, 310],
    ]) {
      const f = { width, height, ratio: w / h },
        size = fit(f);
      assert.ok(size.width <= width + 0.001 && size.height <= height + 0.001);
      assert.ok(Math.abs(size.width / size.height - f.ratio) < 0.0001);
      const zoom = transform(f, initial, center, center, 3);
      assert.equal(zoom.scale, 3);
      const pan = transform(f, zoom, center, { x: 9000, y: -9000 }, 1);
      assert.equal(pan.x, Math.max(0, (size.width * 3 - width) / 2));
      assert.equal(-pan.y || 0, Math.max(0, (size.height * 3 - height) / 2));
      const reset = transform(f, pan, center, center, 0.01);
      assert.equal(reset.scale, 1);
      assert.ok(Math.abs(reset.x) + Math.abs(reset.y) < 0.001);
      assert.equal(transform(f, zoom, center, center, 9).scale, 8);
    }
  }
});
test("Upload type comes from actual JPEG, WebP or PNG bytes", () => {
  const { imageType } = load("src/services/media.ts", {});
  const png = readFileSync("assets/trading.png");
  assert.equal(imageType(Uint8Array.from(png).buffer), "image/png");
  assert.equal(
    imageType(new Uint8Array([255, 216, 255, 224]).buffer),
    "image/jpeg",
  );
  assert.equal(
    imageType(new TextEncoder().encode("RIFF1234WEBP").buffer),
    "image/webp",
  );
  assert.throws(() =>
    imageType(new TextEncoder().encode("not an image").buffer),
  );
});

test("Upload keeps original bytes, canonical MIME and owner path, rejects oversize files and handles cancellation", async () => {
  let selected, options, saved;
  const payload = Uint8Array.from(readFileSync("assets/trading.png")).buffer;
  let sends = 0;
  const storage = {
    from(bucket) {
      return {
        async upload(path, bytes, opts) {
          sends++;
          saved = { bucket, path, bytes, opts };
          return { error: null };
        },
      };
    },
  };
  const { upload, pickImage, saveImage } = load("src/services/db.ts", {
    "expo-image-picker": {
      launchImageLibraryAsync: async (o) => {
        options = o;
        return selected;
      },
    },
    "react-native": { AppState: { addEventListener() {} } },
    "@supabase/supabase-js": { createClient: () => ({ storage }) },
    "./media": load("src/services/media.ts", {}),
    fetch: async () => ({ arrayBuffer: async () => payload }),
  });
  selected = { canceled: true };
  assert.equal(await upload("charts", "owner"), undefined);
  assert.equal(saved, undefined);
  selected = {
    assets: [
      { uri: "local", mimeType: "image/jpeg", fileSize: payload.byteLength },
    ],
  };
  await pickImage("charts", "owner");
  const draft = await pickImage("charts", "owner");
  assert.equal(sends, 0);
  const [path, second] = await Promise.all([
    saveImage(draft),
    saveImage(draft),
  ]);
  assert.equal(second, path);
  assert.equal(await saveImage(draft), path);
  assert.equal(await saveImage("existing-path"), "existing-path");
  assert.equal(sends, 1);
  assert.match(path, /^owner\/.+\.png$/);
  assert.equal(options.quality, 1);
  assert.equal(options.allowsEditing, false);
  assert.equal(saved.bytes, payload);
  assert.equal(saved.opts.upsert, false);
  assert.equal(saved.opts.contentType, "image/png");
  selected.assets[0].fileSize = 17 * 1024 * 1024;
  await assert.rejects(upload("charts", "owner"), /16 MB/);
  await assert.rejects(upload("avatars", "owner"), /5 MB/);
});

test("An ambiguous upload retry uses the same path and only accepts identical bytes", async () => {
  const payload = new Uint8Array([255, 216, 255, 224]).buffer;
  let downloaded = payload;
  const paths = [];
  const storage = {
    from: () => ({
      async upload(path) {
        paths.push(path);
        return paths.length === 1
          ? { error: { message: "timeout" } }
          : { error: { message: "already exists", statusCode: "409" } };
      },
      async createSignedUrl() {
        return { data: { signedUrl: "signed" } };
      },
    }),
  };
  const { pickImage } = load("src/services/db.ts", {
    "expo-image-picker": {
      launchImageLibraryAsync: async () => ({ assets: [{ uri: "local" }] }),
    },
    "react-native": { AppState: { addEventListener() {} } },
    "@supabase/supabase-js": { createClient: () => ({ storage }) },
    "./media": load("src/services/media.ts", {}),
    fetch: async (url) => ({
      ok: true,
      arrayBuffer: async () => (url === "signed" ? downloaded : payload),
    }),
  });
  const draft = await pickImage("charts", "owner");
  await assert.rejects(draft.save(), /Upload failed/);
  assert.equal(await draft.save(), paths[0]);
  assert.equal(paths[1], paths[0]);
  downloaded = new Uint8Array([255, 216, 255, 225]).buffer;
  const other = await pickImage("charts", "owner");
  await assert.rejects(other.save(), /Upload failed/);
  await assert.rejects(other.save(), /Upload failed/);
  assert.equal(paths[2], paths[3]);
});
