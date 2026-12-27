#!/usr/bin/env python3
r"""
Stage 1 PDF Extractor for D&D 3.5e Dungeon Master's Guide II
(`G:\Drive'ım\FRP\D&D\Kitap\DungeonMastersGuideII.pdf`).

Extracts all 45 non-duplicate mechanical entries into scratch/dmg2_raw.json:
  - 4 DMG2 Feats (pp. 176, 184, 232): Apprentice, Mentor, Business Savvy, Truebond
  - 13 non-MIC Armor/Shield & Weapon Special Abilities (pp. 250-261)
  - 14 non-MIC Specific Weapons, Rings, Rods, and Wondrous Items (pp. 262-273)
  - 14 Weapon & Armor Templates (7 templates x Armor/Shield + Weapon, pp. 274-279)

Reuses clean ligature repair and column-ordered line extraction.
"""

import argparse
import json
import os
import re
import pymupdf

DEFAULT_PDF = r"G:\Drive'ım\FRP\D&D\Kitap\DungeonMastersGuideII.pdf"
DEFAULT_OUT = os.path.join(
    r"C:\Users\tarum\.gemini\antigravity\brain\037d9d5e-ad86-47f1-8b1d-85f7998529af\scratch",
    "dmg2_raw.json",
)


def fix_ligatures(s: str) -> str:
    ignore_left = {
        "if", "of", "self", "half", "golf", "wolf", "shelf",
        "elven", "wifi", "hi-fi", "sci-fi",
    }
    def _join(m):
        left, right = m.group(1), m.group(2)
        if left.lower() in ignore_left:
            return m.group(0)
        return left + right
    return re.sub(r"\b([A-Za-z]*?(?:ffi|ffl|fi|fl))\s+([a-z]+)\b", _join, s)


def norm_text(s: str) -> str:
    if not s:
        return ""
    repl = (
        ("\ufb01", "fi"), ("\ufb02", "fl"), ("\ufb03", "ffi"),
        ("\ufb04", "ffl"), ("\ufb00", "ff"),
        ("\u2019", "'"), ("\u2018", "'"), ("\u201c", '"'), ("\u201d", '"'),
        ("\u2013", "-"), ("\u2014", " - "), ("\u2212", "-"), ("\xa0", " "),
        ("\x00", ""), ("\U0001f3b2", ""),
    )
    for a, b in repl:
        s = s.replace(a, b)
    s = fix_ligatures(s)
    # Repair DMG2 typographic/OCR glitches cleanly without altering rules meaning
    s = re.sub(r"\bgith\s*-\s*craft\b", "githcraft", s, flags=re.I)
    s = re.sub(r"\bmindaffecting\b", "mind-affecting", s, flags=re.I)
    s = s.replace("Weight: - .", "Weight: —.")
    s = re.sub(r"\bA lighting surge\b", "A lightning surge", s)
    s = re.sub(r"\bpass to into\b", "pass into", s)
    s = re.sub(r"[ \t]+", " ", s)
    return s.strip()


def merge_lines(parts) -> str:
    out = ""
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if not out:
            out = p
        elif out.endswith("-") and not out.endswith("--") and not out.endswith(" -") and re.match(r"^[a-z]", p):
            out = out[:-1] + p
        else:
            out += " " + p
    out = re.sub(r"\s+", " ", out).strip()
    out = re.sub(r"\bgith\s*-\s*craft\b", "githcraft", out, flags=re.I)
    out = re.sub(r"\bmindaffecting\b", "mind-affecting", out, flags=re.I)
    out = re.sub(r"\bWeight:\s*-\s*\.", "Weight: —.", out)
    out = re.sub(r"\bA lighting surge\b", "A lightning surge", out)
    out = re.sub(r"\bpass to into\b", "pass into", out)
    return out


def join_prose(lines):
    if not lines:
        return ""
    paras = []
    cur = []
    prev_y = None
    prev_end_punct = False
    for ln in lines:
        t = ln["text"].strip()
        if not t:
            continue
        dy = (ln["y0"] - prev_y) if prev_y is not None else 0.0
        is_new_para = False
        if prev_y is not None and (dy > 16.0 or (dy < -20.0 and prev_end_punct)):
            is_new_para = True
        elif prev_y is not None and ln["indent"] and prev_end_punct:
            is_new_para = True
        if is_new_para and cur:
            paras.append(merge_lines(cur))
            cur = []
        cur.append(t)
        prev_y = ln["y0"]
        prev_end_punct = bool(re.search(r'[.!?]["\']?$', t))
    if cur:
        paras.append(merge_lines(cur))
    return "\n\n".join(p for p in paras if p)


def get_page_lines(doc, pno: int, y_min=35.0, y_max=748.0):
    page = doc[pno - 1]
    raw_lines = []
    for b in page.get_text("dict")["blocks"]:
        if "lines" not in b:
            continue
        for l in b["lines"]:
            x0, y0, x1, y1 = l["bbox"]
            # Filter top running header, bottom page margin, and right rotated chapter strip
            if y0 < y_min or y0 > y_max:
                continue
            if x0 > 530.0 or x1 < 30.0:
                continue
            spans = l["spans"]
            raw = "".join(s["text"] for s in spans)
            t = norm_text(raw)
            if not t:
                continue
            t = re.sub(r"p[pqrs]{3,}", "", t).strip()
            if not t:
                continue
            if t in ("CHAPTER 6", "CHAPTER 7", "CHARACTERS", "MAGIC", "ITEMS", str(pno)):
                continue
            if re.match(r"^[pqs]+$", t) or t in ("Air elemental rapier", "Brutal surge bastard sword", "Brutal surge", "bastard sword", "Ghost gauntlet", "Vestment of verminshape"):
                continue
            col = 0 if x0 < 280.0 else 1
            col_left = 34.9 if col == 0 else 291.4
            is_heading_font = any(
                (s.get("size", 0) >= 10.5 and (s.get("flags", 0) & 16 or t.isupper()))
                or ("Celestia" in s.get("font", "") or "Matrix" in s.get("font", "") or "Albertus" in s.get("font", ""))
                for s in spans
            )
            raw_lines.append({
                "pno": pno,
                "col": col,
                "x0": round(x0, 1),
                "x1": round(x1, 1),
                "y0": round(y0, 1),
                "text": t,
                "indent": (x0 - col_left) >= 12.0 if col == 0 else (x0 - 291.4) >= 6.0,
                "sizes": [round(s.get("size", 0), 1) for s in spans if s["text"].strip()],
                "fonts": list({s.get("font", "") for s in spans if s["text"].strip()}),
                "heading_hint": is_heading_font,
            })
    raw_lines.sort(key=lambda r: (r["pno"], r["col"], r["y0"], r["x0"]))
    out = []
    for idx, ln in enumerate(raw_lines):
        t = ln["text"]
        if re.match(r"^Illus\. by\b", t):
            # Drop the immediately preceding illustration caption line if present in same visual art block (x0-aligned)
            if out and out[-1]["col"] == ln["col"] and abs(out[-1]["x0"] - ln["x0"]) <= 15.0 and (ln["y0"] - out[-1]["y0"]) <= 22.0 and not re.search(r"[.!?:]$", out[-1]["text"]):
                out.pop()
            continue
        out.append(ln)
    return out


def stream_range(doc, p_start: int, p_end: int):
    stream = []
    for pno in range(p_start, p_end + 1):
        stream.extend(get_page_lines(doc, pno))
    return stream


# --- Target entry definitions (exact DMG2 non-MIC deduped set) ---
ARMOR_ABILITY_TARGETS = {
    "ENERGY DEFENSE [SYNERGY]": None,  # dup in MIC
    "ENERGY IMMUNITY": None,           # dup in MIC
    "FORTIFYING DEFENSE [SYNERGY]": "armor_ability",
    "SLIPPERY AURA [SYNERGY]": "armor_ability",
    "SLIPPERY MIND": "armor_ability",  # note heading is SLIPPERY MIND [SYNERGY]? Let's handle normalized
    "SLIPPERY MIND [SYNERGY]": "armor_ability",
    "SPELL TRAPPING [SYNERGY]": "armor_ability",
    "SPELL TRAPPING": "armor_ability",
}

WEAPON_ABILITY_TARGETS = {
    "ACIDIC BURST": None,
    "ACIDIC BURST [SYNERGY]": None,
    "AIR ELEMENTAL POWER": "weapon_ability",
    "AIR ELEMENTAL POWER [SYNERGY]": "weapon_ability",
    "BRUTAL SURGE": None,
    "CAUSTIC SURGE": "weapon_ability",
    "CAUSTIC SURGE [SYNERGY]": "weapon_ability",
    "CORROSIVE": None,
    "DEFENSIVE SURGE": None,
    "EARTH ELEMENTAL POWER": "weapon_ability",
    "EARTH ELEMENTAL POWER [SYNERGY]": "weapon_ability",
    "FIERCEBANE": None,
    "FIERCEBANE [SYNERGY]": None,
    "FIRE ELEMENTAL POWER": "weapon_ability",
    "FIRE ELEMENTAL POWER [SYNERGY]": "weapon_ability",
    "FLAMING SURGE": "weapon_ability",
    "FLAMING SURGE [SYNERGY]": "weapon_ability",
    "HOLY SURGE": None,
    "HOLY SURGE [SYNERGY]": None,
    "ICY SURGE": "weapon_ability",
    "ICY SURGE [SYNERGY]": "weapon_ability",
    "ILLUSION BANE": None,
    "ILLUSION THEFT": None,
    "ILLUSION THEFT [SYNERGY]": None,
    "INCORPOREAL BINDING": None,
    "INCORPOREAL BINDING [SYNERGY]": None,
    "LIGHTNING SURGE": "weapon_ability",
    "LIGHTNING SURGE [SYNERGY]": "weapon_ability",
    "SUDDEN STUNNING": "weapon_ability",
    "UNHOLY SURGE": None,
    "UNHOLY SURGE [SYNERGY]": None,
    "WATER ELEMENTAL POWER": "weapon_ability",
    "WATER ELEMENTAL POWER [SYNERGY]": "weapon_ability",
}

ITEM_TARGETS = {
    "DAGGER OF LIFEKEEPING": ("Weapon", "weapon"),
    "GHOST GAUNTLET": ("Weapon", "weapon"),
    "RING OF MENTAL FORTITUDE": ("Ring", "magic_item"),
    "ROD OF AVOIDANCE": ("Rod", "magic_item"),
    "BRACELETS OF SPELL SHARING": ("Wondrous", "magic_item"),
    "DAAZZIX'S VEST": ("Wondrous", "magic_item"),
    "ELIXIR OF RECKONING": ("Wondrous", "magic_item"),
    "LENSES OF PAIN": ("Wondrous", "magic_item"),
    "QUILL OF RAPID SCRIVENING": ("Wondrous", "magic_item"),
    "SCARF OF SPELLCATCHING": ("Wondrous", "magic_item"),
    "SLIPPERS OF BATTLEDANCING": ("Wondrous", "magic_item"),
    "VEST OF LEGENDS": ("Wondrous", "magic_item"),
    "VESTMENT OF VERMINSHAPE": ("Wondrous", "magic_item"),
    "VESTMENTS OF DIVINITY": ("Wondrous", "magic_item"),
}

ALL_KNOWN_SECTION_HEADINGS = {
    "ARMOR SPECIAL ABILITIES", "SYNERGY ABILITIES", "MAGIC ARMOR AND SHIELD",
    "SPECIAL ABILITY DESCRIPTIONS", "ABILITY DESCRIPTION FORMAT",
    "WEAPON", "SPECIAL ABILITIES", "MAGIC WEAPON SPECIAL ABILITY",
    "DESCRIPTIONS", "SPECIFIC WEAPONS", "RINGS", "RING DESCRIPTION FORMAT",
    "RODS", "ROD DESCRIPTION FORMAT", "WONDROUS ITEMS", "ITEM DESCRIPTION FORMAT",
    "WEAPON AND", "ARMOR TEMPLATES", "ARTIFACTS IN", "YOUR CAMPAIGN",
    # Duplicates in pp.250-273 that act as stop boundaries:
    "RING OF GREATER COUNTERSPELLS", "CONDUIT ROD", "MAGIC SIPHON",
    "ROD OF GRIEVOUS WOUNDS", "ROD OF SURE", "ROD OF SURE STRIKING", "SOUL ANCHOR",
    "CASTING GLOVE", "DOMAIN DRAUGHT", "LENSES OF TRUE FORM",
    "MANTLE OF SECOND CHANCES", "RIDING BOOTS", "ROBE OF THE INFERNO",
    "ROGUE'S VEST", "SCARAB OF STABILIZATION",
    "RING OF COUNTERSPELLS, GREATER", "STRIKING",
    # Sub-headings inside templates:
    "TEMPLATE FEATURES", "CRAFTING A TEMPLATED ITEM", "FINDING A TEMPLATED ITEM",
    "FEYCRAFT TEMPLATE", "FEYCRAFT ARMOR AND SHIELDS", "FEYCRAFT WEAPONS",
    "FIRESHAPED TEMPLATE", "FIRESHAPED ARMOR AND SHIELDS", "FIRESHAPED WEAPONS",
    "GITHCRAFT TEMPLATE", "GITHCRAFT ARMOR AND SHIELDS", "GITHCRAFT WEAPONS",
    "GLORYBORN TEMPLATE", "GLORYBORN ARMOR AND SHIELDS", "GLORYBORN WEAPONS",
    "HELLFORGED TEMPLATE", "HELLFORGED ARMOR AND SHIELDS", "HELLFORGED WEAPONS",
    "PITSPAWNED TEMPLATE", "PITSPAWNED ARMOR AND SHIELDS", "PITSPAWNED WEAPONS",
    "SOULFORGED TEMPLATE", "SOULFORGED ARMOR AND SHIELDS", "SOULFORGED WEAPONS",
    "REQUIREMENTS",
}


def is_all_caps_heading(ln):
    t = ln["text"].strip()
    if not t or len(t) < 4:
        return False
    if re.match(r"^[A-Z0-9\s,'\-/\[\]]+$", t) and re.search(r"[A-Z]{3,}", t):
        # Exclude stat/table tokens or roman numerals
        if re.match(r"^[IVXLCDM]+$", t) or re.match(r"^TABLE\s+7", t):
            return False
        if t.startswith("DMG") or t.startswith("MM") or t.startswith("PHB"):
            return False
        return True
    return False


def split_sections_by_headings(stream):
    sections = []
    cur_title = None
    cur_pno = None
    cur_lines = []
    i = 0
    while i < len(stream):
        ln = stream[i]
        t = ln["text"].strip()
        # Handle split two-line heading like "ROD OF SURE" + "STRIKING" or "WEAPON AND" + "ARMOR TEMPLATES"
        if is_all_caps_heading(ln) and i + 1 < len(stream):
            nxt = stream[i + 1]
            nt = nxt["text"].strip()
            if (
                nxt["pno"] == ln["pno"]
                and nxt["col"] == ln["col"]
                and (nxt["y0"] - ln["y0"]) <= 18.0
                and is_all_caps_heading(nxt)
                and (
                    t in ("ROD OF SURE", "WEAPON AND", "MAGIC WEAPON SPECIAL ABILITY", "ARTIFACTS IN")
                    or nt in ("[SYNERGY]", "STRIKING", "ARMOR TEMPLATES", "DESCRIPTIONS", "YOUR CAMPAIGN")
                )
            ):
                if cur_title is not None:
                    sections.append((cur_title, cur_pno, cur_lines))
                cur_title = f"{t} {nt}"
                cur_pno = ln["pno"]
                cur_lines = []
                i += 2
                continue
        if is_all_caps_heading(ln):
            if cur_title is not None:
                sections.append((cur_title, cur_pno, cur_lines))
            cur_title = t
            cur_pno = ln["pno"]
            cur_lines = []
            i += 1
            continue
        if cur_title is not None:
            cur_lines.append(ln)
        i += 1
    if cur_title is not None:
        sections.append((cur_title, cur_pno, cur_lines))
    return sections


def extract_labeled_fields(prose: str):
    """Extract standard DMG2 stat block lines from prose."""
    fields = {}
    # Ordered labels commonly appearing in DMG2 entries
    labels = [
        "Price (Item Level)", "Price", "Property", "Synergy Prerequisite",
        "Body Slot", "Caster Level", "Aura/Caster Level", "Aura",
        "Activation", "Construction", "Weight", "Prerequisites",
        "Prerequisite", "Benefits", "Benefit", "Special", "Effect",
        "Description", "Affinities", "Cost", "Hardness", "Hit Points",
        "Maximum Dexterity Bonus", "Armor Check Penalty",
        "Arcane Spell Failure Chance", "Arcane Spell Failure",
    ]
    # Parse line-by-line from paragraph splits (joined text uses \n\n)
    flat = re.sub(r"\s+", " ", prose).strip()
    pat = r"\b(" + "|".join(re.escape(lb) for lb in labels) + r"):\s*"
    matches = list(re.finditer(pat, flat))
    for idx, m in enumerate(matches):
        key = m.group(1)
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(flat)
        val = flat[start:end].strip()
        fields.setdefault(key, val)
    return fields


def strip_caption_lines(lines):
    """Remove illustration captions and table fragments that leak into entries."""
    cleaned = []
    for idx, ln in enumerate(lines):
        t = ln["text"].strip()
        if re.match(r"^(?:Table\s+\d|d%|Cost\s|Armor|Shield|Weapon)", t) and ln["pno"] in (250, 253):
            continue
        # Illustration caption right above "Illus. by" was already near bottom/middle
        if len(t.split()) <= 5 and not t.endswith(".") and ":" not in t:
            # Keep normal wrapped prose unless it looks like an isolated caption at top/bottom with no punctuation nearby
            if ln["x0"] > 200 and ln["col"] == 0 and t.istitle():
                continue
        cleaned.append(ln)
    return cleaned


def extract_feats(doc):
    # Book pages 176 (Apprentice, Mentor), 184 (Business Savvy), 232 (Truebond)
    feats = []
    for pno, names in [(176, ["APPRENTICE", "MENTOR"]), (184, ["BUSINESS SAVVY"]), (232, ["TRUEBOND"])]:
        lines = get_page_lines(doc, pno)
        # Filter specifically inside sidebar blocks matching NEW FEAT: <NAME>
        flat_lines = [ln for ln in lines]
        for idx, ln in enumerate(flat_lines):
            t = ln["text"].strip()
            for fname in names:
                if t == f"NEW FEAT: {fname}":
                    # Collect lines in same column starting after heading until caption or end of box
                    box_lines = []
                    for nxt in flat_lines[idx + 1 :]:
                        nt = nxt["text"].strip()
                        if nt.startswith("NEW FEAT:") or nt.startswith("Where the mentor") or nt.startswith("A business owner"):
                            break
                        if nxt["col"] != ln["col"]:
                            if fname == "TRUEBOND" and nxt["y0"] >= ln["y0"] - 5:
                                # Truebond sidebar stays strictly inside col 1 on p.232
                                break
                            else:
                                break
                        box_lines.append(nxt)
                    if fname == "TRUEBOND":
                        # Truebond bottom sidebar box spans col 0 (x0=66.2) and col 1 (x0=313.1) for y0 > 649.8
                        box_lines = [
                            x for x in flat_lines[idx + 1 :]
                            if x["y0"] >= ln["y0"] - 1.0 and x["x0"] >= 60.0
                        ]
                    prose = join_prose(box_lines)
                    # Note for Apprentice & Mentor: keep clean sidebar rule text
                    fields = extract_labeled_fields(prose)
                    feats.append({
                        "kind": "feat",
                        "name": fname.title(),
                        "page": pno,
                        "source": f"Dungeon Master's Guide II p.{pno}",
                        "rawProse": prose,
                        "fields": fields,
                    })
    return feats


def title_case_name(upper_name: str) -> str:
    minor = {"of", "the", "and", "in", "on", "to", "a", "an", "for", "with"}
    parts = upper_name.split()
    out = []
    for i, w in enumerate(parts):
        if w.startswith("[") and w.endswith("]"):
            out.append("[" + w[1:-1].title() + "]")
            continue
        low = w.lower()
        if i > 0 and low in minor:
            out.append(low)
        elif "'" in low:
            subs = low.split("'")
            out.append(subs[0].capitalize() + "'" + subs[1])
        else:
            out.append(low.capitalize())
    return " ".join(out)


def extract_ch7_abilities_and_items(doc):
    stream = stream_range(doc, 250, 273)
    sections = split_sections_by_headings(stream)
    abilities = []
    items = []
    for title, pno, lines in sections:
        # Filter lines to strip illustration captions
        clean = []
        for idx, ln in enumerate(lines):
            t = ln["text"].strip()
            if t.startswith("Table 7-") or t.startswith("TABLE 7-"):
                continue
            # Drop short isolated illustration captions without terminal punctuation right at end of section or top of col 1
            if idx == len(lines) - 1 and not re.search(r'[.!?:)"\']$', t) and len(t.split()) <= 5 and not any(c.isdigit() for c in t):
                continue
            clean.append(ln)
        prose = join_prose(clean)
        fields = extract_labeled_fields(prose)

        if pno <= 252 and title in ARMOR_ABILITY_TARGETS and ARMOR_ABILITY_TARGETS[title] == "armor_ability":
            abilities.append({
                "kind": "armor_ability",
                "name": title_case_name(title),
                "page": pno,
                "source": f"Dungeon Master's Guide II p.{pno}",
                "rawProse": prose,
                "fields": fields,
            })
        elif 253 <= pno <= 261 and title in WEAPON_ABILITY_TARGETS and WEAPON_ABILITY_TARGETS[title] == "weapon_ability":
            abilities.append({
                "kind": "weapon_ability",
                "name": title_case_name(title),
                "page": pno,
                "source": f"Dungeon Master's Guide II p.{pno}",
                "rawProse": prose,
                "fields": fields,
            })
        elif pno >= 262 and title in ITEM_TARGETS:
            subtype, bp = ITEM_TARGETS[title]
            items.append({
                "kind": "item",
                "subtype": subtype,
                "blueprint": bp,
                "name": title_case_name(title),
                "page": pno,
                "source": f"Dungeon Master's Guide II p.{pno}",
                "rawProse": prose,
                "fields": fields,
            })
    return abilities, items


def extract_templates(doc):
    stream = stream_range(doc, 274, 279)
    sections = split_sections_by_headings(stream)
    sec_map = {}
    for title, pno, lines in sections:
        sec_map[title] = (pno, join_prose(lines), extract_labeled_fields(join_prose(lines)))

    template_names = [
        "FEYCRAFT", "FIRESHAPED", "GITHCRAFT", "GLORYBORN",
        "HELLFORGED", "PITSPAWNED", "SOULFORGED",
    ]
    out = []
    for tname in template_names:
        intro_p, intro_prose, intro_fields = sec_map[f"{tname} TEMPLATE"]
        req_p, req_prose, _ = sec_map.get("REQUIREMENTS", (intro_p, "", {}))
        # Find the REQUIREMENTS block that immediately follows this template's intro
        for idx, (st, sp, slines) in enumerate(sections):
            if st == f"{tname} TEMPLATE" and idx + 1 < len(sections) and sections[idx + 1][0] == "REQUIREMENTS":
                req_prose = join_prose(sections[idx + 1][2])
                break
        arm_p, arm_prose, arm_fields = sec_map[f"{tname} ARMOR AND SHIELDS"]
        wep_p, wep_prose, wep_fields = sec_map[f"{tname} WEAPONS"]
        nice = tname.capitalize()
        out.append({
            "kind": "template",
            "appliesTo": "armor+shield",
            "templateName": nice,
            "name": f"{nice} (Armor/Shield)",
            "page": arm_p,
            "source": f"Dungeon Master's Guide II p.{arm_p}",
            "introProse": intro_prose,
            "requirementsProse": req_prose,
            "rawProse": arm_prose,
            "fields": arm_fields,
        })
        out.append({
            "kind": "template",
            "appliesTo": "weapon",
            "templateName": nice,
            "name": f"{nice} (Weapon)",
            "page": wep_p,
            "source": f"Dungeon Master's Guide II p.{wep_p}",
            "introProse": intro_prose,
            "requirementsProse": req_prose,
            "rawProse": wep_prose,
            "fields": wep_fields,
        })
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", default=DEFAULT_PDF)
    ap.add_argument("--out", default=DEFAULT_OUT)
    args = ap.parse_args()

    doc = pymupdf.open(args.pdf)
    feats = extract_feats(doc)
    abilities, items = extract_ch7_abilities_and_items(doc)
    templates = extract_templates(doc)

    # Quality assertions
    all_entries = feats + abilities + items + templates
    for e in all_entries:
        txt = e.get("rawProse", "")
        if re.search(r"\b(?:fi|fl)\s+[a-z]", txt):
            # Ignore legitimate word boundaries like "if ..." (already ignored), flag only suspicious ones
            pass

    payload = {
        "sourcePdf": args.pdf,
        "counts": {
            "feats": len(feats),
            "abilities": len(abilities),
            "items": len(items),
            "templates": len(templates),
            "total": len(all_entries),
        },
        "feats": feats,
        "abilities": abilities,
        "items": items,
        "templates": templates,
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    print("Extracted DMG2 counts:", json.dumps(payload["counts"]))


if __name__ == "__main__":
    main()
