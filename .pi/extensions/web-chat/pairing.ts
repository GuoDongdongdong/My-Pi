import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

export async function readPairingToken(file = "web-chat-token"): Promise<string | undefined> {
	const path = join(getAgentDir(), file);
	try {
		const token = await readFile(path, "utf8");
		if (!/^[a-f0-9]{64}$/.test(token)) throw new Error(`无效的网页访问令牌：${path}`);
		return token;
	} catch (error) {
		if (isErrorCode(error, "ENOENT")) return undefined;
		throw error;
	}
}

export async function pairBrowser(file = "web-chat-token"): Promise<string> {
	const saved = await readPairingToken(file);
	if (saved) return saved;
	const dir = getAgentDir();
	await mkdir(dir, { recursive: true, mode: 0o700 });
	const token = randomBytes(32).toString("hex");
	try {
		await writeFile(join(dir, file), token, { flag: "wx", mode: 0o600 });
		return token;
	} catch (error) {
		if (isErrorCode(error, "EEXIST")) {
			const existing = await readPairingToken(file);
			if (existing) return existing;
		}
		throw error;
	}
}

function isErrorCode(error: unknown, code: string) {
	return error instanceof Error && "code" in error && error.code === code;
}
