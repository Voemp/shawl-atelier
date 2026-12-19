#!/usr/bin/env bun
/**
 * 单文件程序的资源优化：把 dist/ 复制到暂存目录，然后
 *   1. 按界面实际用到的字符对 @font-face 字体做子集化（subset-font / HarfBuzz WASM）
 *   2. 去掉只有现代浏览器才支持的产物里多余的 .woff 旧格式与未被用到的字体分片
 *   3. 同步精简 CSS 里的 @font-face 规则
 * 这样内嵌进可执行文件的资源从约 10.8 MB 降到约 1.1 MB。
 */
import fs from "node:fs";
import path from "node:path";
import subsetFont from "subset-font";

export interface OptimizedAssetsSummary {
  readonly originalFiles: number;
  readonly originalBytes: number;
  readonly files: number;
  readonly bytes: number;
  readonly cssBytesBefore: number;
  readonly cssBytesAfter: number;
  readonly fontBlocksKept: number;
  readonly fontBlocksDropped: number;
  readonly fontFilesKept: number;
  readonly fontBytesBefore: number;
  readonly fontBytesAfter: number;
}

interface UnicodeRange {
  readonly start: number;
  readonly end: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function summarizeDirectory(directory: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        files += 1;
        bytes += fs.statSync(fullPath).size;
      }
    }
  };
  walk(directory);
  return { files, bytes };
}

function collectSourceText(directory: string): string {
  let text = "";
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "assets") continue;
      text += collectSourceText(fullPath);
    } else if (/\.(tsx?|css|html)$/.test(entry.name)) {
      text += `${fs.readFileSync(fullPath, "utf8")}\n`;
    }
  }
  return text;
}

function collectUsedCharacters(projectRoot: string): string[] {
  const used = new Set<string>();
  const sourceText =
    collectSourceText(path.join(projectRoot, "src")) +
    fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  for (const character of sourceText) used.add(character);
  // 文件名输入框、像素坐标等内容是动态的，保留完整可打印 ASCII。
  for (let codePoint = 0x20; codePoint <= 0x7e; codePoint += 1) {
    used.add(String.fromCodePoint(codePoint));
  }
  return [...used];
}

function parseUnicodeRange(value: string): UnicodeRange[] {
  const ranges: UnicodeRange[] = [];
  for (const raw of value.split(",")) {
    const token = raw.trim().replace(/^U\+/i, "");
    if (!token) continue;
    const parts = token.split("-");
    const start = Number.parseInt(parts[0], 16);
    const end = parts[1] ? Number.parseInt(parts[1], 16) : start;
    if (Number.isFinite(start) && Number.isFinite(end)) ranges.push({ start, end });
  }
  return ranges;
}

export async function optimizeDistAssets(options: {
  readonly projectRoot: string;
  readonly sourceDist: string;
  readonly outputDist: string;
}): Promise<OptimizedAssetsSummary> {
  const { projectRoot, sourceDist, outputDist } = options;
  if (!fs.existsSync(path.join(sourceDist, "index.html"))) {
    throw new Error(`找不到前端构建产物：${path.join(sourceDist, "index.html")}`);
  }

  const original = summarizeDirectory(sourceDist);
  fs.rmSync(outputDist, { recursive: true, force: true });
  fs.cpSync(sourceDist, outputDist, { recursive: true });

  const assetsDir = path.join(outputDist, "assets");
  const cssFiles = fs.readdirSync(assetsDir).filter((name) => name.endsWith(".css"));
  if (cssFiles.length === 0) throw new Error("构建产物里没有找到 CSS 文件。");

  const usedCharacters = collectUsedCharacters(projectRoot);
  const usedCodePoints = usedCharacters.map((character) => character.codePointAt(0)!);
  const keptFontFiles = new Set<string>();
  let fontBlocksKept = 0;
  let fontBlocksDropped = 0;
  let cssBytesBefore = 0;
  let cssBytesAfter = 0;
  let fontBytesBefore = 0;
  let fontBytesAfter = 0;

  for (const cssFileName of cssFiles) {
    const cssPath = path.join(assetsDir, cssFileName);
    const css = fs.readFileSync(cssPath, "utf8");
    cssBytesBefore += Buffer.byteLength(css);

    const replacements = new Map<string, string | null>();
    const blocks = [...css.matchAll(/@font-face\{[^}]*\}/g)].map((match) => match[0]);

    for (const block of blocks) {
      const rangeMatch = /unicode-range:([^;}]+)/i.exec(block);
      const ranges = rangeMatch ? parseUnicodeRange(rangeMatch[1]) : null;
      const charactersInRange = ranges
        ? usedCharacters.filter((_, index) => {
            const codePoint = usedCodePoints[index];
            return ranges.some((range) => codePoint >= range.start && codePoint <= range.end);
          })
        : usedCharacters;

      if (charactersInRange.length === 0) {
        replacements.set(block, null);
        fontBlocksDropped += 1;
        continue;
      }

      const urls = [...block.matchAll(/url\(\.\/([^)]+)\)/g)].map((match) => match[1]);
      if (urls.length === 0) {
        // 已经被 Vite 内联成 data: URI 的小分片，保留原样。
        replacements.set(block, block);
        fontBlocksKept += 1;
        continue;
      }

      const woff2 = urls.find((url) => url.endsWith(".woff2"));
      const oldWoffs = urls.filter((url) => url.endsWith(".woff"));
      let updatedBlock = block;

      if (woff2) {
        const woff2Path = path.join(assetsDir, woff2);
        const input = fs.readFileSync(woff2Path);
        fontBytesBefore += input.byteLength;
        const subset = await subsetFont(input, charactersInRange.join(""), { targetFormat: "woff2" });
        fs.writeFileSync(woff2Path, subset);
        fontBytesAfter += subset.byteLength;
        keptFontFiles.add(woff2);
      }

      for (const woff of oldWoffs) {
        const woffPath = path.join(assetsDir, woff);
        if (fs.existsSync(woffPath)) {
          fontBytesBefore += fs.statSync(woffPath).size;
          fs.rmSync(woffPath, { force: true });
        }
        updatedBlock = updatedBlock.replace(
          new RegExp(`,?\\s*url\\(["']?\\./${escapeRegExp(woff)}["']?\\)\\s*format\\(["']woff["']\\)`, "g"),
          "",
        );
      }

      replacements.set(block, updatedBlock);
      fontBlocksKept += 1;
    }

    let updatedCss = css;
    for (const [block, replacement] of replacements) {
      updatedCss = updatedCss.replace(block, replacement ?? "");
    }
    fs.writeFileSync(cssPath, updatedCss);
    cssBytesAfter += Buffer.byteLength(updatedCss);
  }

  // 删除没有被任何保留规则引用的字体文件。
  for (const name of fs.readdirSync(assetsDir)) {
    if (/\.(woff2?|ttf|otf)$/i.test(name) && !keptFontFiles.has(name)) {
      fs.rmSync(path.join(assetsDir, name), { force: true });
    }
  }

  const optimized = summarizeDirectory(outputDist);
  return {
    originalFiles: original.files,
    originalBytes: original.bytes,
    files: optimized.files,
    bytes: optimized.bytes,
    cssBytesBefore,
    cssBytesAfter,
    fontBlocksKept,
    fontBlocksDropped,
    fontFilesKept: keptFontFiles.size,
    fontBytesBefore,
    fontBytesAfter,
  };
}
