import { r as __toESM } from "./rolldown-runtime-SbdDWaPq.js";
import { t as useLayoutEffect2 } from "./dist-VsLohZdM.js";
import { t as require_react } from "./react-CKx91yRf.js";
// ../.miaoda-overlay/shadcn/node_modules/.pnpm/@radix-ui+react-use-callback-ref@1.1.5_@types+react@19.3.3_react@18.3.1/node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", {
	value,
	configurable: true
});
var useReactInsertionEffect = import_react[" useInsertionEffect ".trim().toString()];
function useCallbackRef(callback) {
	const callbackRef = import_react.useRef(callback);
	if (typeof useReactInsertionEffect === "function") useReactInsertionEffect(() => {
		callbackRef.current = callback;
	});
	else useLayoutEffect2(() => {
		callbackRef.current = callback;
	});
	return import_react.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name(useCallbackRef, "useCallbackRef");
export { useCallbackRef as t };
