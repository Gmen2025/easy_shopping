const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const babel = require("@babel/core");

function nodes(value) {
  if (!value || typeof value !== "object") return [];
  return Array.isArray(value) ? value.flatMap(nodes) : [value, ...nodes(value.props?.children)];
}
function text(value) {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(text).join("");
  return text(value?.props?.children || []);
}
function imageUrlModule() {
  const filename = path.join(__dirname, "..", "assets", "common", "getImageUrl.js");
  const { code } = babel.transformSync(fs.readFileSync(filename, "utf8"), {
    filename, configFile: false, babelrc: false, plugins: ["@babel/plugin-transform-modules-commonjs"],
  });
  const exports = {};
  vm.runInNewContext(code, { exports, require: () => "https://example.invalid/api/v1/" });
  return exports;
}

test("admin store design preserves scoped refresh, period selection and income navigation", async () => {
  const filename = path.join(__dirname, "..", "Screens", "Admin", "AdminAccount.js");
  const { code } = babel.transformSync(fs.readFileSync(filename, "utf8"), {
    filename, configFile: false, babelrc: false,
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
  });
  const periods = Object.fromEntries(["daily", "weekly", "monthly", "quarterly", "yearly"].map((period, index) =>
    [period, { sales: index + 10, earnings: index + 20, orders: 3, completedOrders: 2, unitsSold: 4,
      averageOrder: 5, reviews: 1, averageRating: 4.5, start: "2026-11-01T06:39:25.021Z", end: "2026-11-08T06:39:25.021Z" }]));
  const data = { periods, products: { total: 5, approved: 4, pending: 1, readyFulfillments: 2 },
    inventory: { unitsInStock: 12 }, orders: { pending: 1 }, activeOrders: [], recentOrders: [] };
  const profile = { account: { _id: "store1", name: "Scoped market" } };
  const values = [];
  let cursor = 0, focus, destination;
  const calls = [];
  const react = {
    createElement: (type, props, ...children) => typeof type === "function" ? type({ ...props, children }) : { type, props: { ...props, children } },
    useState: (initial) => { const index = cursor++; if (!(index in values)) values[index] = initial; return [values[index], (value) => { values[index] = value; }]; },
    useRef: (initial) => { const index = cursor++; if (!(index in values)) values[index] = { current: initial }; return values[index]; },
    useCallback: (fn) => fn,
  };
  const dependencies = {
    react, "react-native": new Proxy({ StyleSheet: { create: (styles) => styles } }, { get: (target, key) => target[key] || key }),
    "react-native-vector-icons/FontAwesome": "Icon",
    "@react-native-picker/picker": { Picker: Object.assign((props) => ({ type: "Picker", props }), { Item: "PickerItem" }) },
    "@react-navigation/native": { useFocusEffect: (callback) => { focus = callback; } },
    "../../assets/common/finance": { financeError: (error) => error.message, operatorRequest: async (url) => {
      calls.push(url); return url.endsWith("/profile") ? profile : data;
    } },
    "../../assets/common/operatorWorkspace": { businessPath: (kind, id, view) => `${kind}/${id}/${view}`, validateBusiness: (value) => value },
    "../../assets/common/getImageUrl": imageUrlModule(),
  };
  const exports = {};
  vm.runInNewContext(code, { exports, require: (name) => {
    assert.ok(name in dependencies, `Unexpected import: ${name}`); return dependencies[name];
  } });
  const render = () => { cursor = 0; return exports.default({ route: { params: { kind: "store", accountId: "store1" } },
    navigation: { navigate: (...args) => { destination = args; }, goBack() {} } }); };
  render(); focus();
  await new Promise((resolve) => setImmediate(resolve));
  let output = render();
  for (const title of ["Account Business Dashboard", "Scoped market", "Business Performance", "Gross Activity", "Products & Inventory", "Ready fulfillments"]) {
    assert.ok(text(output).includes(title), `Missing section: ${title}`);
  }
  const periodPicker = nodes(output).find((node) => node.props?.accessibilityLabel === "Analytics period");
  assert.equal(periodPicker.props.selectedValue, "weekly");
  periodPicker.props.onValueChange("monthly");
  output = render();
  assert.equal(nodes(output).find((node) => node.props?.accessibilityLabel === "Analytics period").props.selectedValue, "monthly");
  assert.ok(nodes(output).some((node) => node.type === "Text" && text(node) === "12"));
  const income = nodes(output).find((node) => node.type === "TouchableOpacity" && text(node).includes("Products, inventory & income"));
  income.props.onPress();
  assert.equal(destination[0], "IncomeDashboard");
  assert.equal(destination[1].accountId, "store1");
  assert.equal(destination[1].admin, true);
  await nodes(output).find((node) => node.props?.accessibilityLabel === "Refresh dashboard").props.onPress();
  assert.deepEqual(calls, ["store/store1/profile", "store/store1/dashboard", "store/store1/profile", "store/store1/dashboard"]);
});

for (const kind of ["store", "driver"]) {
  test(`switching ${kind} dashboard sections never renders the previous section's data`, async () => {
    const filename = path.join(__dirname, "..", "Screens", "Admin", "AdminAccount.js");
    const { code } = babel.transformSync(fs.readFileSync(filename, "utf8"), {
      filename, configFile: false, babelrc: false,
      plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
    });
    const periods = Object.fromEntries(["daily", "weekly", "monthly", "quarterly", "yearly"].map((period) =>
      [period, kind === "store" ? { sales: 1, earnings: 2, orders: 3 } : { income: 1 }]));
    const dashboard = kind === "store"
      ? { periods, activeOrders: [], recentOrders: [], products: {}, inventory: {}, orders: {} }
      : { periods, recentDeliveries: [] };
    const responses = {
      dashboard, assignments: [
        { _id: "assignment", orderItems: [{ product: { name: "Apple", image: "/uploads/apple.png", images: ["/uploads/one.png", "/uploads/two.png"] } }] },
        { _id: "assignment2", orderItems: [{ product: { name: "Orange", image: "/uploads/orange.png" } }] },
      ], fulfillment: { products: [] }, reviews: { reviews: [] },
      queue: { queue: [] }, "available-deliveries": { orders: [] }, "completed-today": { orders: [] },
      rides: { driver: {}, riders: [], payments: [] }, wallet: { walletBalance: 1, transactions: [] },
    };
    const values = [];
    let cursor = 0, focus;
    const react = {
      createElement: (type, props, ...children) => typeof type === "function" ? type({ ...props, children }) : { type, props: { ...props, children } },
      useState: (initial) => { const index = cursor++; if (!(index in values)) values[index] = initial; return [values[index], (value) => { values[index] = typeof value === "function" ? value(values[index]) : value; }]; },
      useRef: (initial) => { const index = cursor++; if (!(index in values)) values[index] = { current: initial }; return values[index]; },
      useCallback: (fn) => fn,
    };
    const dependencies = {
      react, "react-native": new Proxy({ StyleSheet: { create: (styles) => styles } }, { get: (target, key) => target[key] || key }),
      "react-native-vector-icons/FontAwesome": "Icon",
      "@react-native-picker/picker": { Picker: Object.assign((props) => ({ type: "Picker", props }), { Item: "PickerItem" }) },
      "@react-navigation/native": { useFocusEffect: (callback) => { if (!focus) focus = callback; } },
      "../../assets/common/finance": { financeError: (error) => error.message, operatorRequest: async (url) => {
        const view = url.split("/").pop();
        return view === "profile" ? { account: { _id: "account", name: "Account",
          ...(kind === "store" ? { logo: "/uploads/logo.png" } : { profilePhotoUrl: "/uploads/driver.png" }) },
          locations: [], inventoryEnabled: false } : responses[view];
      } },
      "../../assets/common/operatorWorkspace": { businessPath: (type, id, view) => `${type}/${id}/${view}`, validateBusiness: (value) => value },
      "../../assets/common/getImageUrl": imageUrlModule(),
    };
    const exports = {};
    vm.runInNewContext(code, { exports, require: (name) => {
      assert.ok(name in dependencies, `Unexpected import: ${name}`); return dependencies[name];
    } });
    const render = () => {
      cursor = 0; focus = null;
      return exports.default({ route: { params: { kind, accountId: "account" } }, navigation: { navigate() {}, goBack() {} } });
    };
    const finishLoad = async () => { focus(); await new Promise(setImmediate); return render(); };
    render();
    let output = await finishLoad();
    const sections = kind === "store"
      ? ["assignments", "fulfillment", "reviews", "profile", "add", "notify"]
      : ["queue", "available-deliveries", "completed-today", "rides", "wallet", "profile", "notify"];
    const expected = {
      assignments: "#gnment", fulfillment: "No legacy product fulfillments", reviews: "No reviews",
      queue: "No orders or deliveries", "available-deliveries": "No orders or deliveries",
      "completed-today": "No orders or deliveries", rides: "Ride profile & preferences",
      wallet: "Commission wallet", profile: "Account holder", add: "Create product for Account",
      notify: `Notify this ${kind === "store" ? "owner" : "driver"}`, dashboard: "Active & recent activity",
    };
    for (const section of sections) {
      for (const next of [section, "dashboard"]) {
        nodes(output).find((node) => node.type === "Picker").props.onValueChange(next);
        output = render();
        assert.ok(nodes(output).some((node) => node.type === "ActivityIndicator"), `${next} should wait for its own data`);
        assert.ok(!text(output).includes("Active & recent activity"), `${next} rendered stale dashboard content`);
        output = await finishLoad();
        assert.ok(!nodes(output).some((node) => node.type === "ActivityIndicator"), `${next} did not finish loading`);
        assert.ok(text(output).includes(expected[next]), `${next} did not render its content`);
        if (next === "profile") {
          const image = nodes(output).find((node) => node.type === "Image");
          assert.equal(image.props.source.uri, `https://example.invalid/uploads/${kind === "store" ? "logo" : "driver"}.png`);
          assert.ok(!text(output).includes("/uploads/"));
          image.props.onError();
          output = render();
          assert.ok(text(output).includes("Image unavailable"));
          assert.ok(!nodes(output).some((node) => node.type === "Image"));
        }
        if (next === "assignments") {
          const assignment = () => nodes(output).find((node) => node.props?.accessibilityLabel === "Order assignment");
          const other = () => nodes(output).find((node) => node.props?.accessibilityLabel === "Order assignment2");
          assert.equal(assignment().props.accessibilityState.expanded, false);
          assert.equal(other().props.accessibilityState.expanded, false);
          assert.ok(!text(output).includes("Apple"));
          assignment().props.onPress();
          output = render();
          assert.equal(assignment().props.accessibilityState.expanded, true);
          assert.equal(other().props.accessibilityState.expanded, false);
          assert.ok(text(output).includes("Apple"));
          assert.ok(!text(output).includes("Orange"));
          assert.deepEqual(nodes(output).filter((node) => node.type === "Image").map((node) => node.props.source.uri),
            ["https://example.invalid/uploads/apple.png", "https://example.invalid/uploads/one.png", "https://example.invalid/uploads/two.png"]);
          assert.ok(!text(output).includes("/uploads/"));
          other().props.onPress();
          output = render();
          assert.equal(other().props.accessibilityState.expanded, true);
          assert.ok(text(output).includes("Apple") && text(output).includes("Orange"));
          assignment().props.onPress();
          output = render();
          assert.equal(assignment().props.accessibilityState.expanded, false);
          assert.ok(!text(output).includes("Apple") && text(output).includes("Orange"));
        }
      }
    }
  });
}
