import type { ExtensionContext, SessionEntry } from "@earendil-works/pi-coding-agent";

export function createUsageReader(ctx: ExtensionContext) {
	let cachedLeaf: string | undefined;
	let cachedModel: ExtensionContext["model"];
	let totals = countUsage([]);
	let context: ReturnType<ExtensionContext["getContextUsage"]>;
	return (leaf: string) => {
		const model = ctx.model;
		if (leaf !== cachedLeaf) totals = countUsage(ctx.sessionManager.getEntries());
		if (leaf !== cachedLeaf || model !== cachedModel) context = ctx.getContextUsage();
		cachedLeaf = leaf;
		cachedModel = model;
		return {
			model: model ? `${model.provider}/${model.id}` : undefined,
			thinking: ctx.thinkingLevel,
			context,
			totals,
		};
	};
}

function countUsage(entries: SessionEntry[]) {
	const totals = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 };
	// Match /session: count saved usage across the whole file, including compacted and inactive branches.
	for (const entry of entries) {
		const usage =
			entry.type === "usage" || entry.type === "compaction" || entry.type === "branch_summary"
				? entry.usage
				: entry.type === "message" && (entry.message.role === "assistant" || entry.message.role === "toolResult")
					? entry.message.usage
					: undefined;
		if (!usage) continue;
		totals.input += usage.input;
		totals.output += usage.output;
		totals.cacheRead += usage.cacheRead;
		totals.cacheWrite += usage.cacheWrite;
		totals.cost += usage.cost.total;
	}
	return totals;
}
