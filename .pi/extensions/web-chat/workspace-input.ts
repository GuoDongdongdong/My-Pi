import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function workspaceInput(pi: ExtensionAPI) {
	pi.on("input", ({ text }) => {
		// RPC dispatches commands before input hooks. Decode the browser's literal slash only afterwards.
		if (text.startsWith("//")) return { action: "transform", text: text.slice(1) };
	});
}
