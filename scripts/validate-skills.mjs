#!/usr/bin/env node
/**
 * Validates all SKILL.md files in skills/ and plugins/<plugin>/skills/.
 *
 * Checks:
 *  - Required frontmatter fields: name, description (with YAML block-scalar support)
 *  - `name` matches the folder name (lowercase letters, digits, and hyphens only)
 *  - `description` is non-empty and <= 500 characters
 *  - `plugin` (optional) is a known plugin in marketplace.json and lists this skill
 *  - Every relative markdown link in SKILL.md resolves to an existing file
 *  - Every references/*.md file is referenced from SKILL.md (directly or transitively)
 */

import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { basename, join, relative, resolve } from "path";
import { fileURLToPath } from "url";

const __dir = fileURLToPath(new URL(".", import.meta.url));
const root = join(__dir, "..");
const skillsDir = join(root, "skills");
const pluginsDir = join(root, "plugins");
const marketplacePath = join(root, ".claude-plugin", "marketplace.json");

const MAX_DESCRIPTION_CHARS = 500;

// Skills that live in skills/ but are shipped by no plugin.
const UNSHIPPED_SKILLS = new Set(["ducklake"]);

// ── helpers ──────────────────────────────────────────────────────────────────

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return null;
  const fmText = match[1];
  const body = content.slice(match[0].length);
  const lines = fmText.split(/\r?\n/);
  const fields = {};

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) {
      i++;
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) {
      i++;
      continue;
    }
    const key = kv[1];
    let value = kv[2].trim();

    if (/^[>|][-+]?$/.test(value)) {
      const blockLines = [];
      i++;
      while (i < lines.length && (lines[i].startsWith(" ") || lines[i].startsWith("\t") || lines[i].trim() === "")) {
        if (lines[i].trim() !== "") blockLines.push(lines[i].trim());
        i++;
      }
      fields[key] = blockLines.join(value.startsWith(">") ? " " : "\n").trim();
      continue;
    }

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    fields[key] = value.trim();
    i++;
  }
  return { fields, body };
}

function listSkillDirs(baseDir) {
  if (!existsSync(baseDir)) return [];
  return readdirSync(baseDir)
    .map((entry) => join(baseDir, entry))
    .filter((full) => statSync(full).isDirectory() && existsSync(join(full, "SKILL.md")));
}

function discoverSkillDirs() {
  const dirs = [];
  for (const d of listSkillDirs(skillsDir)) {
    dirs.push({ dir: d, isTopLevel: true });
  }
  if (existsSync(pluginsDir)) {
    for (const entry of readdirSync(pluginsDir)) {
      const pSkills = join(pluginsDir, entry, "skills");
      for (const d of listSkillDirs(pSkills)) {
        dirs.push({ dir: d, isTopLevel: false });
      }
    }
  }
  return dirs.sort((a, b) => a.dir.localeCompare(b.dir));
}

function loadKnownPlugins() {
  const marketplace = JSON.parse(readFileSync(marketplacePath, "utf8"));
  const pluginMap = {};
  for (const plugin of marketplace.plugins ?? []) {
    for (const skillPath of plugin.skills ?? []) {
      const skillName = basename(skillPath);
      (pluginMap[skillName] ??= []).push(plugin.name);
    }
  }
  return { pluginNames: marketplace.plugins.map((p) => p.name), pluginMap };
}

function stripCode(markdown) {
  // Remove fenced code blocks, then inline code spans.
  return markdown.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]+`/g, "");
}

function extractRelativeLinks(markdown) {
  const cleaned = stripCode(markdown);
  const links = [];
  const re = /\[[^\]]*\]\(([^)]+)\)/g;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    let target = m[1].trim();
    if (target.startsWith("<") && target.endsWith(">")) target = target.slice(1, -1).trim();
    target = target.split(/\s+/)[0].split("#")[0].split("?")[0].trim();
    if (!target || /^(https?:|mailto:|data:|tel:)/i.test(target)) continue;
    links.push(target);
  }
  return links;
}

function findUnreferencedReferences(skillDir) {
  const refsDir = join(skillDir, "references");
  if (!existsSync(refsDir) || !statSync(refsDir).isDirectory()) return [];

  const refFiles = readdirSync(refsDir)
    .filter((name) => name.endsWith(".md"))
    .map((name) => resolve(refsDir, name));
  if (refFiles.length === 0) return [];

  const refSet = new Set(refFiles);
  const visited = new Set([resolve(skillDir, "SKILL.md")]);
  const queue = [resolve(skillDir, "SKILL.md")];
  const reachableRefs = new Set();

  while (queue.length > 0) {
    const current = queue.shift();
    const content = readFileSync(current, "utf8");
    const currentDir = resolve(current, "..");
    // Match markdown links and plain relative mentions like `references/foo.md`.
    const targets = new Set(extractRelativeLinks(content));
    for (const m of content.matchAll(/references\/[A-Za-z0-9_./-]+\.md/g)) {
      targets.add(m[0]);
    }
    for (const target of targets) {
      const candidate = resolve(currentDir, target);
      if (!refSet.has(candidate)) {
        const fromSkillRoot = resolve(skillDir, target);
        if (refSet.has(fromSkillRoot) && !reachableRefs.has(fromSkillRoot)) {
          reachableRefs.add(fromSkillRoot);
          if (!visited.has(fromSkillRoot)) {
            visited.add(fromSkillRoot);
            queue.push(fromSkillRoot);
          }
        }
        continue;
      }
      if (!reachableRefs.has(candidate)) {
        reachableRefs.add(candidate);
        if (!visited.has(candidate)) {
          visited.add(candidate);
          queue.push(candidate);
        }
      }
    }
  }

  return refFiles
    .filter((f) => !reachableRefs.has(f))
    .map((f) => relative(skillDir, f));
}

// ── validation ────────────────────────────────────────────────────────────────

const { pluginNames, pluginMap } = loadKnownPlugins();
const discovered = discoverSkillDirs();

let errors = 0;
let warnings = 0;

for (const { dir: skillPath, isTopLevel } of discovered) {
  const folder = basename(skillPath);
  const label = relative(root, skillPath);
  const skillFile = join(skillPath, "SKILL.md");
  const content = readFileSync(skillFile, "utf8");

  const parsed = parseFrontmatter(content);
  if (!parsed) {
    console.error(`❌  ${label}: SKILL.md has no frontmatter`);
    errors++;
    continue;
  }

  const { fields: fm, body } = parsed;
  const issues = [];

  for (const field of ["name", "description"]) {
    if (!fm[field]) issues.push(`missing or empty required field: ${field}`);
  }

  if (fm.description && fm.description.length > MAX_DESCRIPTION_CHARS) {
    issues.push(`description length ${fm.description.length} exceeds max ${MAX_DESCRIPTION_CHARS} chars`);
  }

  if (fm.name && fm.name !== folder) {
    issues.push(`name "${fm.name}" doesn't match folder "${folder}"`);
  }

  if (fm.name && !/^[a-z0-9-]+$/.test(fm.name)) {
    issues.push(`name "${fm.name}" must be lowercase letters, digits, and hyphens only`);
  }

  if (fm.plugin && !pluginNames.includes(fm.plugin)) {
    issues.push(`plugin "${fm.plugin}" is not in marketplace.json (known: ${pluginNames.join(", ")})`);
  }

  const expectedPlugins = pluginMap[folder];
  if (fm.plugin && expectedPlugins && !expectedPlugins.includes(fm.plugin)) {
    issues.push(`plugin "${fm.plugin}" doesn't match marketplace.json (listed in: ${expectedPlugins.join(", ")})`);
  }

  if (isTopLevel && !expectedPlugins && !UNSHIPPED_SKILLS.has(folder)) {
    console.warn(`⚠️   ${label}: not listed in marketplace.json`);
    warnings++;
  }

  for (const link of extractRelativeLinks(body)) {
    const resolved = resolve(skillPath, link);
    if (!existsSync(resolved)) {
      issues.push(`broken relative link in SKILL.md: "${link}"`);
    }
  }

  for (const orphan of findUnreferencedReferences(skillPath)) {
    issues.push(`unreferenced file in references/: "${orphan}"`);
  }

  if (issues.length > 0) {
    for (const issue of issues) {
      console.error(`❌  ${label}: ${issue}`);
    }
    errors++;
  } else {
    console.log(`✅  ${label} (desc: ${fm.description.length}c, plugin: ${fm.plugin ?? "-"})`);
  }
}

console.log(`\n${discovered.length} skills checked — ${errors} error(s), ${warnings} warning(s)`);
if (errors > 0) process.exit(1);
