import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const applications = join(homedir(), "Applications");
const app = join(applications, "Pi Workbench.app");

try {
  if (platform() !== "darwin") throw new Error("Pi 工作台启动器仅适用于 macOS。");
  await install();
  console.log(`已安装 Pi 工作台：${app}`);
} catch (error) {
  console.error(error.stderr?.trim() || error.message);
  process.exitCode = 1;
}

async function install() {
  const path = process.env.PATH ?? "";
  const cli = await findExecutable(path, "pi");
  const project = process.cwd();
  const source = fileURLToPath(new URL("./launcher.swift", import.meta.url));
  const script = fileURLToPath(new URL("./workspace.mjs", import.meta.url));
  const agent = process.env.PI_CODING_AGENT_DIR?.replace(/^~\//, `${homedir()}/`);
  await mkdir(applications, { recursive: true });
  const temporary = await mkdtemp(join(applications, ".pi-launcher-"));
  try {
    const bundle = join(temporary, "Pi Workbench.app");
    const contents = join(bundle, "Contents");
    const executables = join(contents, "MacOS");
    await mkdir(executables, { recursive: true });
    await run("xcrun", ["swiftc", "-O", source, "-o", join(executables, "PiWorkbench")]);
    const fields = {
      CFBundleIdentifier: "local.pi.workspace-launcher",
      CFBundleExecutable: "PiWorkbench",
      CFBundleName: "Pi 工作台",
      CFBundleDisplayName: "Pi 工作台",
      CFBundlePackageType: "APPL",
      CFBundleShortVersionString: "1.0",
      CFBundleVersion: "1",
      NSHighResolutionCapable: true,
      PiNode: process.execPath,
      PiCLI: cli,
      PiWorkspaceScript: script,
      PiProjectDirectory: project,
      PiPath: path,
      ...(agent ? { PiAgentDirectory: resolve(agent) } : {}),
    };
    const info = join(contents, "Info.plist");
    await writeFile(info, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "https://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
${Object.entries(fields).map(([key, value]) => `<key>${key}</key>${typeof value === "boolean" ? "<true/>" : xmlString(value)}`).join("\n")}
</dict></plist>\n`);
    await run("plutil", ["-lint", info]);
    await run("codesign", ["--sign", "-", bundle]);
    // A nonempty app at the destination is never overwritten by rename.
    try {
      await rename(bundle, app);
    } catch (error) {
      if (error.code === "ENOTEMPTY" || error.code === "EEXIST") {
        throw new Error(`${app} 已存在。更新前请先退出并把旧应用移出该目录。`);
      }
      throw error;
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

async function findExecutable(path, command) {
  for (const dir of path.split(delimiter).filter(Boolean)) {
    const candidate = resolve(dir, command);
    try { await access(candidate, constants.X_OK); return candidate; } catch { /* Continue through PATH. */ }
  }
  throw new Error(`找不到 ${command}，请先安装 Node 版 Pi。`);
}

function xmlString(value) {
  return `<string>${value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</string>`;
}
