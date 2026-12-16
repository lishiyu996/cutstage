import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { compileEpisode } from "../src/compile/compile.ts";

const root = resolve(process.argv[2] ?? "public/active");
const read = (file) => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const script = read("过程/剧本.json");
const marks = read("过程/重点标记.json");
const timeline = read(script.timeline);
const shots = [...script.hook.shots, ...script.body.shots];
const media = Object.fromEntries(
  [...new Set(shots.map(({ source }) => source))].map((source) => {
    const probe = execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height",
        "-of",
        "json",
        resolve(root, source),
      ],
      { encoding: "utf8" },
    );
    const [{ width, height }] = JSON.parse(probe).streams;
    const isVideo = /\.mp4$/i.test(source);
    const proxy = `过程/媒体/代理/${basename(source).replace(/\s+/g, "_")}`;
    return [source, { width, height, isVideo, path: isVideo && existsSync(resolve(root, proxy)) ? proxy : source }];
  }),
);

const compiled = compileEpisode(script, marks, timeline, media);
const keys = ["fx", "fy", "zoom", "rx", "ry", "rz"];
const format = (numbers) => `(${numbers.map((n) => Number(n.toFixed(3))).join(", ")})`;
const pose = (p) => format(keys.map((key) => p[key]));
const markLabel = (mark) =>
  `${mark.kind}@${mark.frame} ${format(mark.kind === "point" ? [mark.x, mark.y] : [mark.x, mark.y, mark.w, mark.h])}`;

console.log("# Episode 换算报告\n");
console.log(
  `工具 **${script.tool.name}**。合计 ${compiled.layout.totalFrames} 帧（片头 ${compiled.layout.introFrames} 帧），${timeline.fps} fps。`,
);
console.log("\n帧区间为左闭右开。Pose 顺序为 (fx, fy, zoom, rx, ry, rz)。\n");
console.log("| 段 | 镜头 | 段内 / 成片帧区间 | 镜头类型 · 切镜模式 | 重点标记（含关联效果） | 换算起止 Pose |");
console.log("| --- | --- | --- | --- | --- | --- |");
for (const part of compiled.parts) {
  for (const entry of part.shots) {
    const { shot, from, to, start, end, transition, marks: shotMarks, effects } = entry;
    const labels = shotMarks.map((mark) => {
      const linkedEffects = effects.filter((item) => item.mark === mark).map(({ effect }) => effect.type);
      const note = mark.note?.replaceAll("|", "／").replace(/\s+/g, " ").trim();
      return [markLabel(mark), note, linkedEffects.join("、")].filter(Boolean).join(" · ");
    });
    const interval = `[${from}, ${to}) / [${part.start + from}, ${part.start + to})`;
    console.log(
      `| ${part.id} | ${shot.id} | ${interval} | ${shot.camera} · ${transition} | ${labels.join("<br>") || "—"} | ${pose(start)} → ${pose(end)} |`,
    );
  }
}
console.log("\n## 规则校验警告\n");
if (compiled.warnings.length) compiled.warnings.forEach((warning) => console.log(`- ${warning}`));
else console.log("无。");
