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
    require: (key) => modules[key] || {},
    performance: { now },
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
