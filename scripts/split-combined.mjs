// 使い方: node scripts/split-combined.mjs assets/bulk/*.txt
// 出力: assets/text/{id}.en.txt / assets/text/{id}.ja.txt
import fs from "fs";
import path from "path";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("Usage: node scripts/split-combined.mjs assets/bulk/*.txt");
  process.exit(1);
}
fs.mkdirSync("assets/text", { recursive: true });

const headerRe = /^\s*☆{2}\s*(\d+)\s*[-–—－]?\s*(\d{1,2})\s*$/; // ☆☆1-1, ☆☆1-16 等
const jpCharRe = /[\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF。！？]/;

function normId(unit, num) {
  const u = String(parseInt(unit, 10));
  const n = String(parseInt(num, 10)).padStart(2, "0");
  return `${u}-${n}`;
}
function isDialog(id){ return parseInt(id.split("-")[1], 10) <= 15; }

function splitIntoSubblocks(lines) {
  // 空行でサブブロックに分割（英ブロックと日ブロックを分ける）
  const blocks = [];
  let buf = [];
  const flush = () => { if (buf.some(s=>s.trim()!=="")) { blocks.push(buf); } buf = []; };
  for (const line of lines) {
    if (line.trim() === "") { flush(); }
    else { buf.push(line); }
  }
  flush();
  return blocks;
}
function stripMarkers(lines){
  // 行頭の★/☆ + 空白を除去、前後空白トリム、空行は落とす
  return lines.map(s => s.replace(/^[★☆]\s*/, "").trim()).filter(Boolean);
}
function joinLines(lines){ return lines.join(" ").replace(/\s+/g," ").trim(); }

function splitEnSentences(text){
  const t = text.replace(/\s+/g," ").trim();
  if (!t) return [];
  return t.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/).map(s=>s.trim()).filter(Boolean);
}
function splitJaSentences(text){
  const t = text.replace(/\s+/g," ").trim();
  if (!t) return [];
  return t.split(/(?<=[。！？])\s*/).filter(Boolean);
}
function removeQuestionRows(id, enArr, jaArr){
  // もう除外しない
  return [enArr, jaArr];
}
function balanceJa(en, ja){
  if (ja.length === en.length) return ja;
  if (ja.length === 1 && en.length > 1) return Array(en.length).fill(ja[0]);
  if (ja.length > en.length && en.length > 0) {
    const keep = ja.slice(0, en.length - 1);
    const rest = ja.slice(en.length - 1).join(" ");
    return [...keep, rest];
  }
  if (ja.length < en.length) return [...ja, ...Array(en.length - ja.length).fill("")];
  return ja;
}

// 1) 見出しごとに英/日サブブロックを拾う
const sections = new Map(); // id -> { enChunks:[], jaChunks:[] }
function addSectionLines(id, lines){
  const blocks = splitIntoSubblocks(lines);
  const obj = sections.get(id) ?? { enChunks: [], jaChunks: [] };
  for (const b of blocks){
    const hasJP = b.some(s => jpCharRe.test(s));
    (hasJP ? obj.jaChunks : obj.enChunks).push(b);
  }
  sections.set(id, obj);
}

for (const file of files){
  const raw = fs.readFileSync(file, "utf8").split(/\r?\n/);
  let curId = null;
  let buf = [];
  const flush = () => {
    if (curId) addSectionLines(curId, buf);
    buf = [];
  };
  for (const line of raw){
    const m = line.match(headerRe);
    if (m){
      flush();
      curId = normId(m[1], m[2]);
      continue;
    }
    buf.push(line);
  }
  flush();
}

// 2) 各IDごとに en/ja を整形して .en.txt / .ja.txt を出力
let wrote = 0;
for (const [id, {enChunks, jaChunks}] of sections){
  let enLines = [], jaLines = [];

  if (isDialog(id)){
    // 対話文: チャンク内の各行をそのまま発話扱い
    enLines = enChunks.flatMap(stripMarkers);
    jaLines = jaChunks.flatMap(stripMarkers);
  } else {
    // 説明文: 段落を統合して文分割
    const enPara = joinLines(enChunks.map(stripMarkers).map(joinLines));
    const jaPara = joinLines(jaChunks.map(stripMarkers).map(joinLines));
    enLines = splitEnSentences(enPara);
    jaLines = splitJaSentences(jaPara);
  }

  [enLines, jaLines] = removeQuestionRows(id, enLines, jaLines);
  jaLines = balanceJa(enLines, jaLines);

  const enOut = path.join("assets/text", `${id}.en.txt`);
  const jaOut = path.join("assets/text", `${id}.ja.txt`);
  fs.writeFileSync(enOut, enLines.join("\n"));
  fs.writeFileSync(jaOut, jaLines.join("\n"));
  wrote++;
  console.log(`[split] ${id} en:${enLines.length} ja:${jaLines.length}`);
}
console.log(`done. wrote ${wrote} ids to assets/text/`);
