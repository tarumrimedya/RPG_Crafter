#!/usr/bin/env python3
"""
Stage 1 PDF Extractor for D&D 3.5e Player's Handbook II (`Rule Books/Players Handbook II 3.5.pdf`).
Extracts:
  1. Chapter 2 Alternate Class Features (pp. 32-70, 2-col) -> ~21 PHB2 ACFs
  2. Chapter 3 Feats (pp. 71-94, 2-col) -> PHB2 feats for gap-check import
  3. Chapter 4 Spell List Summaries (pp. 96-101 top, 2-col) -> shortDescription map
  4. Chapter 4 New Spells (pp. 101 bottom - 128, 3-col) -> PHB2 spells
Writes intermediate JSON to the artifact scratch directory.
"""

import argparse
import json
import os
import re
import pymupdf

SCHOOLS_RX = re.compile(
    r'^(Abjuration|Conjuration|Divination|Enchantment|Evocation|Illusion|Necromancy|Transmutation|Universal)\b',
    re.I,
)
STAT_KEYS_RX = re.compile(
    r'^(Level|Components?|Casting Time|Range|Targets?(?:\s+(?:and|or)\s+(?:Targets?|Effect|Area))?|Area(?:\s+(?:and|or)\s+Target)?|Effect(?:\s+(?:and|or)\s+Area)?|Duration|Saving Throw|Spell Resistance)\s*:\s*(.*)$',
    re.I,
)
KEY_MAP = {
    'level': 'levelRaw',
    'component': 'componentsRaw',
    'components': 'componentsRaw',
    'casting time': 'castingTime',
    'range': 'range',
    'target': 'target',
    'targets': 'target',
    'target or targets': 'target',
    'target and effect': 'target',
    'target or area': 'target',
    'area or target': 'area',
    'area': 'area',
    'effect': 'effect',
    'effect and area': 'area',
    'duration': 'duration',
    'saving throw': 'savingThrow',
    'spell resistance': 'spellResistance',
}
SIDEBAR_CHROME = {
    'CHAPTER 1', 'CHAPTER 2', 'CHAPTER 3', 'CHAPTER 4',
    'EXPANDED', 'CLASSES', 'NEW SPELLS', 'FEATS', 'NEW FEATS',
    'CHARACTER', 'THEMES', 'OPTIONS',
}


def fix_stat_key_kerning(s: str) -> str:
    pairs = (
        (r'\bLe\s+vel\s*:', 'Level:'),
        (r'\bCo\s+mponents?\s*:', 'Components:'),
        (r'\bCa\s+sting\s+Ti\s*me\s*:', 'Casting Time:'),
        (r'\bCa\s+sting\s+Time\s*:', 'Casting Time:'),
        (r'\bRa\s+nge\s*:', 'Range:'),
        (r'\bTa\s+rgets?\s*:', lambda m: m.group(0).replace(' ', '')),
        (r'\bAr\s+ea\s*:', 'Area:'),
        (r'\bEf\s+fect\s*:', 'Effect:'),
        (r'\bDu\s+ration\s*:', 'Duration:'),
        (r'\bSa\s+ving\s+Th\s*row\s*:', 'Saving Throw:'),
        (r'\bSp\s+ell\s+Res\s*istance\s*:', 'Spell Resistance:'),
    )
    for pat, repl in pairs:
        s = re.sub(pat, repl, s)
    return s


def fix_ligatures(s: str) -> str:
    # Repair PDF broken fi/fl/ffi/ffl ligatures ("fi ghter" -> "fighter", "Benefi t" -> "Benefit", "fl ank" -> "flank")
    ignore_left = {'if', 'of', 'self', 'half', 'golf', 'wolf', 'shelf', 'elven', 'wifi', 'hi-fi', 'sci-fi'}
    def _join(m):
        left, right = m.group(1), m.group(2)
        if left.lower() in ignore_left:
            return m.group(0)
        return left + right
    return re.sub(r'\b([A-Za-z]*?(?:ffi|ffl|fi|fl))\s+([a-z]+)\b', _join, s)


def norm_text(s: str) -> str:
    if not s:
        return ''
    repl = (
        ('\ufb01', 'fi'), ('\ufb02', 'fl'), ('\ufb03', 'ffi'), ('\ufb04', 'ffl'), ('\ufb00', 'ff'),
        ('\u2019', "'"), ('\u2018', "'"), ('\u201c', '"'), ('\u201d', '"'),
        ('\u2013', '-'), ('\u2014', ' - '), ('\u2212', '-'), ('\xa0', ' '),
        ('\x00', ''), ('\U0001f3b2', ''),
    )
    for a, b in repl:
        s = s.replace(a, b)
    s = fix_ligatures(s)
    s = fix_stat_key_kerning(s)
    s = re.sub(r'[ \t]+', ' ', s)
    return s.strip()


def norm_key(name: str) -> str:
    s = norm_text(name).replace('\u2020', '').strip().lower()
    return re.sub(r'\s+', ' ', s)


def merge_lines(parts) -> str:
    out = ''
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if not out:
            out = p
        elif out.endswith('-') and not out.endswith('--') and re.match(r'^[a-z]', p):
            out = out[:-1] + p
        else:
            out += ' ' + p
    return re.sub(r'\s+', ' ', out).strip()


def join_prose_lines(lines_with_meta) -> str:
    if not lines_with_meta:
        return ''
    paras = []
    cur = []
    prev_y = None
    prev_end_punct = False
    base_x = min(ln['x0'] for ln in lines_with_meta)
    for ln in lines_with_meta:
        t = ln['text'].strip()
        if not t:
            continue
        dy = (ln['y0'] - prev_y) if prev_y is not None else 0.0
        is_new_para = False
        if prev_y is not None and (dy > 15.0 or dy < -20):
            is_new_para = True
        elif prev_y is not None and (ln['x0'] - base_x) >= 6.0 and prev_end_punct and (ln['x0'] - base_x) <= 18.0:
            is_new_para = True
        if is_new_para and cur:
            paras.append(merge_lines(cur))
            cur = []
        cur.append(t)
        prev_y = ln['y0']
        prev_end_punct = bool(re.search(r'[.!?]["\']?$', t))
    if cur:
        paras.append(merge_lines(cur))
    return '\n\n'.join(p for p in paras if p)


def page_col_lines(page, pno_zero: int, col_cuts, y_min=0.0, y_max=9999.0, strip_sup=False):
    out = []
    blocks = page.get_text('dict')['blocks']
    for b in blocks:
        if 'lines' not in b:
            continue
        for l in b['lines']:
            x0, y0, x1, y1 = l['bbox']
            if y0 < y_min or y0 > y_max:
                continue
            if x0 < 35.0 or x0 > 540.0:
                continue
            spans = l['spans']
            if not spans:
                continue
            f0 = spans[0]['font']
            sz0 = spans[0]['size']
            if 'Alchemy-Gold' in f0 or 'FRFellType' in f0 or 'X-Files' in f0 or 'IndecisionLines' in f0:
                continue
            raw_txt = ''.join(s['text'] for s in spans if (not strip_sup or s['size'] >= 7.2) and 'IndecisionLines' not in s['font'])
            txt = norm_text(raw_txt)
            txt = re.sub(r'\bp+q{4,}r+s*\b', '', txt, flags=re.I).strip()
            if not txt or txt.startswith('Illus.'):
                continue
            if 'Pterra' in f0 and txt.upper() in SIDEBAR_CHROME and (x0 < 45.0 or x0 > 530.0):
                continue
            if sz0 >= 19.0 and len(txt) <= 3:
                continue
            col = 0
            for idx, cut in enumerate(col_cuts):
                if x0 >= cut:
                    col = idx + 1
            lead_font = spans[0]['font']
            if len(spans) > 1 and re.match(r'^(\d+\s*|[A-Za-z]{3,6}\s+)$', spans[0]['text']):
                lead_font = spans[1]['font']
            out.append({
                'page': pno_zero + 1,
                'col': col,
                'x0': round(x0, 2),
                'y0': round(y0, 2),
                'font': f0,
                'leadFont': lead_font,
                'size': round(sz0, 2),
                'text': txt,
            })
    out.sort(key=lambda r: (r['col'], round(r['y0'], 1), r['x0']))
    return out


def extract_acfs(doc) -> list:
    """Extract all Chapter 2 Alternate Class Features (pp. 32-70, 0-based 31..69)."""
    stream = []
    for pno in range(31, 70):
        cuts = [302.0] if (pno % 2 == 1) else [276.0]
        stream.extend(page_col_lines(doc[pno], pno, cuts))

    acfs = []
    cur_class = ''
    skip_acf_subtitles = {
        'SCARS', 'FIGHTER BATTLECRIES', 'BARBARIAN BATTLECRIES', 'MAKING A PROPHECY',
        'SUPERNATURAL PENALTIES', 'SUPERNATURAL PENALTIES AND BONUSES',
    }
    section_stop_titles = {
        'STARTING PACKAGES', 'CHARACTER THEMES', 'ALTERNATIVE CLASS FEATURES',
    }
    headings = []
    i = 0
    n = len(stream)
    while i < n:
        ln = stream[i]
        if 'Pterra' in ln['font'] and ln['size'] >= 16.5:
            t_up = ln['text'].upper().strip()
            if t_up not in SIDEBAR_CHROME and 'CHAPTER' not in t_up and 'EXPANDED CLASSES' not in t_up:
                cur_class = ' '.join(w.capitalize() for w in t_up.split())
            i += 1
            continue
        if 'Pterra' in ln['font'] and 12.5 <= ln['size'] <= 15.5 and ln['text'] == ln['text'].upper():
            j = i + 1
            while j < n and 'Pterra' in stream[j]['font'] and 12.5 <= stream[j]['size'] <= 15.5 and stream[j]['page'] == ln['page'] and stream[j]['col'] == ln['col'] and abs(stream[j]['y0'] - stream[j - 1]['y0']) <= 22.0:
                j += 1
            title = ' '.join(stream[k]['text'] for k in range(i, j)).strip()
            if title.upper() not in skip_acf_subtitles:
                headings.append((i, j, title, cur_class, ln['page']))
            i = j
            continue
        i += 1

    for idx, (h_start, b_start, title, cls_name, page) in enumerate(headings):
        if title.upper() in section_stop_titles:
            continue
        b_end = headings[idx + 1][0] if (idx + 1) < len(headings) else n
        for k in range(b_start, b_end):
            if 'Pterra' in stream[k]['font'] and stream[k]['size'] >= 16.5:
                b_end = k
                break
        body_lines = [ln for ln in stream[b_start:b_end] if not ('Pterra' in ln['font'] and ln['text'].upper() in skip_acf_subtitles)]
        full_txt = join_prose_lines(body_lines)
        # Strip inline ornamental sidebar blocks (Scars / Prophet / Supernatural Penalties) & Berserker Battle Cries
        full_txt = re.sub(r"\n\nEvery scar has a story[\s\S]*?(?=\n\nLevel:)", '', full_txt)
        full_txt = re.sub(r"\n\nWhat's the point of being a prophet[\s\S]*?(?=\n\ntimes the spell's level)", '', full_txt)
        full_txt = re.sub(r"\n\nAND BONUSES Talk with your DM[\s\S]*?(?=\n\nwispy flames)", '', full_txt)
        full_txt = re.sub(r"\n\nBelow are a few battle cries[\s\S]*?(?=\n\nBenefit:)", '', full_txt)
        full_txt = re.sub(r'\n{3,}', '\n\n', full_txt).strip()
        if 'Replaces:' not in full_txt and 'replaces your' not in full_txt.lower():
            continue
        lvl_m = re.search(r'\bLevel:\s*(.+?)(?=\s*\bReplaces:|\s*\bBenefit:|\n\n|$)', full_txt, re.S)
        rep_m = re.search(r'\bReplaces:\s*(.+?)(?=\s*\bBenefit:|\n\n|$)', full_txt, re.S)
        ben_m = re.search(r'\bBenefit:\s*(.+)$', full_txt, re.S)
        acfs.append({
            'className': cls_name,
            'title': title,
            'page': page,
            'levelText': lvl_m.group(1).strip() if lvl_m else '',
            'replacesText': rep_m.group(1).strip() if rep_m else '',
            'benefitText': ben_m.group(1).strip() if ben_m else full_txt,
            'text': full_txt,
        })
    return acfs


def extract_feats(doc) -> list:
    """Extract all Chapter 3 Feats (pp. 71-94, 0-based 70..93)."""
    stream = []
    for pno in range(70, 94):
        cuts = [302.0] if (pno % 2 == 1) else [276.0]
        # Skip feat summary tables (pp. 72-73 top where feat names are tiny or in table rows)
        stream.extend(page_col_lines(doc[pno], pno, cuts))

    skip_titles = {
        'GENERAL FEATS', 'CEREMONY FEATS', 'COMBAT FORM FEATS', 'DIVINE FEATS',
        'HERITAGE FEATS', 'METAMAGIC FEATS', 'TACTICAL FEATS', 'FEAT DESCRIPTIONS',
        'CEREMONY FEATS; COMBAT FORM FEATS',
    }
    starts = []
    i = 0
    n = len(stream)
    while i < n:
        ln = stream[i]
        if 'Pterra' in ln['font'] and 12.5 <= ln['size'] <= 15.5 and ln['text'] == ln['text'].upper() and ln['text'] not in skip_titles:
            j = i + 1
            while j < n and 'Pterra' in stream[j]['font'] and 12.5 <= stream[j]['size'] <= 15.5 and stream[j]['page'] == ln['page'] and stream[j]['col'] == ln['col'] and abs(stream[j]['y0'] - stream[j - 1]['y0']) <= 22.0:
                j += 1
            title = ' '.join(stream[k]['text'] for k in range(i, j)).strip()
            look = ' '.join(stream[k]['text'] for k in range(j, min(n, j + 10)))
            if re.search(r'\b(Prerequisites?|Benefit)\s*:', look, re.I):
                starts.append((i, j, title, ln['page']))
                i = j
                continue
        i += 1

    feats = []
    for idx, (s_start, b_start, title, page) in enumerate(starts):
        b_end = starts[idx + 1][0] if (idx + 1) < len(starts) else n
        for k in range(b_start, b_end):
            if 'Pterra' in stream[k]['font'] and stream[k]['size'] >= 16.5:
                b_end = k
                break
        body_lines = stream[b_start:b_end]
        full_txt = join_prose_lines(body_lines)
        tags_m = re.match(r'^(\[[A-Za-z\s,]+\])', title)
        clean_title = title
        tag_tokens = []
        # Detect [Fighter], [Divine], etc. right after title in first line
        if body_lines and re.match(r'^\[[^\]]+\]$', body_lines[0]['text']):
            tag_tokens = [t.strip() for t in body_lines[0]['text'].strip('[]').split(',') if t.strip()]
        pr_m = re.search(r'\bPrerequisites?:\s*([^\n]+?)(?=\s*\bBenefit:|\n\n|$)', full_txt, re.S)
        ben_m = re.search(r'\bBenefit:\s*(.+?)(?=\n\n\s*\b(?:Normal|Special):|\b(?:Normal|Special):|$)', full_txt, re.S)
        feats.append({
            'title': clean_title,
            'page': page,
            'tagTokens': tag_tokens,
            'prerequisites': pr_m.group(1).strip() if pr_m else '',
            'benefit': ben_m.group(1).strip() if ben_m else full_txt,
            'text': full_txt,
        })
    return feats


def extract_spell_summaries(doc) -> dict:
    """Extract Ch.4 Spell List concise summaries (pp. 96-101 top, 2-col)."""
    summaries = {}
    stream = []
    for pno in range(95, 101):
        cuts = [302.0] if (pno % 2 == 1) else [276.0]
        ymax = 345.0 if pno == 100 else 9999.0
        stream.extend(page_col_lines(doc[pno], pno, cuts, y_max=ymax, strip_sup=True))

    cur_name = None
    cur_desc = []
    for ln in stream:
        if 'Pterra' in ln['font']:
            if cur_name and cur_desc:
                summaries.setdefault(norm_key(cur_name), merge_lines(cur_desc))
            cur_name = None
            cur_desc = []
            continue
        is_bold = 'Semibold' in ln['leadFont']
        # Note: sometimes school abbr ("Abjur ", "Illus ", "Necro ") precedes bold spell name
        clean_t = re.sub(r'^(Abjur|Conj|Div|Ench|Evoc|Illus|Necro|Trans|Univ)\s+', '', ln['text'])
        m = re.match(r'^([^:]{2,55}):\s*(.+)$', clean_t) if is_bold else None
        if m:
            if cur_name and cur_desc:
                cleaned_desc = re.sub(r'\s+(?:Abj(?:ur)?|Conj|Div|Ench|Evoc|Illus|Necro|Trans|Univ)\s*$', '', merge_lines(cur_desc)).strip()
                summaries.setdefault(norm_key(cur_name), cleaned_desc)
            cur_name = m.group(1).strip()
            cur_desc = [m.group(2).strip()]
        elif cur_name:
            cur_desc.append(ln['text'])
    if cur_name and cur_desc:
        cleaned_desc = re.sub(r'\s+(?:Abj(?:ur)?|Conj|Div|Ench|Evoc|Illus|Necro|Trans|Univ)\s*$', '', merge_lines(cur_desc)).strip()
        summaries.setdefault(norm_key(cur_name), cleaned_desc)
    return summaries


def extract_spells(doc, summaries: dict) -> list:
    """Extract Chapter 4 New Spells (p. 101 bottom y>=345 through p. 128, 3-col)."""
    stream = []
    for pno in range(100, 128):
        cuts = [224.0, 389.0] if (pno % 2 == 1) else [198.0, 363.0]
        ymin = 345.0 if pno == 100 else 0.0
        stream.extend(page_col_lines(doc[pno], pno, cuts, y_min=ymin))

    def is_sp_title(ln):
        return (
            'Pterra' in ln['font']
            and 10.2 <= ln['size'] <= 12.4
            and len(ln['text']) >= 3
            and not re.match(r'^\d+(ST|ND|RD|TH)-LEVEL\b', ln['text'], re.I)
            and ln['text'].upper() not in SIDEBAR_CHROME
        )

    starts = []
    i = 0
    n = len(stream)
    while i < n:
        if is_sp_title(stream[i]):
            j = i + 1
            while j < n and is_sp_title(stream[j]) and stream[j]['page'] == stream[i]['page'] and stream[j]['col'] == stream[i]['col'] and abs(stream[j]['y0'] - stream[j - 1]['y0']) <= 18.0:
                j += 1
            look = [stream[k]['text'] for k in range(j, min(n, j + 4))]
            if any(SCHOOLS_RX.match(t) or t.lower().startswith('level:') for t in look):
                starts.append((i, j))
                i = j
                continue
        i += 1

    spells = []
    for idx, (s_start, h_start) in enumerate(starts):
        s_end = starts[idx + 1][0] if (idx + 1) < len(starts) else n
        title = ' '.join(stream[k]['text'] for k in range(s_start, h_start)).strip()
        body_lines = stream[h_start:s_end]
        if not body_lines:
            continue

        k_idx = 0
        school_parts = []
        while k_idx < len(body_lines):
            ln = body_lines[k_idx]
            if STAT_KEYS_RX.match(ln['text']):
                break
            if k_idx < 4 and ('Semibold' not in ln['font'] or ln['text'].startswith('[')):
                school_parts.append(ln['text'])
                k_idx += 1
            else:
                break

        meta = {
            'title': title,
            'page': stream[s_start]['page'],
            'schoolRaw': ' '.join(school_parts).strip(),
            'levelRaw': '',
            'componentsRaw': '',
            'castingTime': '',
            'range': '',
            'target': '',
            'area': '',
            'effect': '',
            'duration': '',
            'savingThrow': '',
            'spellResistance': '',
        }
        cur_key = None
        last_y = None
        last_col = None
        last_page = None
        key_x0 = None
        prose_start = k_idx
        while k_idx < len(body_lines):
            ln = body_lines[k_idx]
            m = STAT_KEYS_RX.match(ln['text'])
            if m:
                cur_key = KEY_MAP[m.group(1).lower()]
                meta[cur_key] = m.group(2).strip()
                last_y = ln['y0']
                last_col = ln['col']
                last_page = ln['page']
                key_x0 = ln['x0']
                k_idx += 1
                prose_start = k_idx
                continue
            if cur_key is not None:
                same_col = (ln['page'] == last_page and ln['col'] == last_col)
                dy = (ln['y0'] - last_y) if same_col else 0.0
                looks_like_prose = bool(re.match(r'^(This spell|As |Unlike |You |The |If |When |While )', ln['text']))
                # Across columns, only absorb indented continuation lines (x0 offset >= 6pt mod column step 165)
                col_shifted_indent = (not same_col and ln['y0'] < 90 and ((ln['x0'] % 165) > ((key_x0 % 165) + 4.0)))
                next_is_stat = (k_idx + 1 < len(body_lines)) and bool(STAT_KEYS_RX.match(body_lines[k_idx + 1]['text']))
                if ('MediumIt' not in ln['font'] or next_is_stat) and not looks_like_prose and (col_shifted_indent or (0 < dy <= 14.5)):
                    meta[cur_key] = (meta[cur_key] + ' ' + ln['text']).strip()
                    last_y = ln['y0']
                    last_col = ln['col']
                    last_page = ln['page']
                    k_idx += 1
                    prose_start = k_idx
                    continue
            break

        prose_lines = body_lines[prose_start:]
        first_non_italic = next((pi for pi, r in enumerate(prose_lines) if 'MediumIt' not in r['font']), None)
        flavor = ''
        mech_lines = prose_lines
        if first_non_italic is not None and first_non_italic > 0:
            flavor = join_prose_lines(prose_lines[:first_non_italic])
            mech_lines = prose_lines[first_non_italic:]

        full_text = join_prose_lines(prose_lines)
        mech_text = join_prose_lines(mech_lines) if mech_lines else full_text
        spells.append({
            **meta,
            'flavor': flavor,
            'mechText': mech_text,
            'text': full_text,
            'shortDescription': summaries.get(norm_key(title), ''),
        })
    return spells


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pdf', default=r'Rule Books\Players Handbook II 3.5.pdf')
    ap.add_argument(
        '--out',
        default=r'C:\Users\tarum\.gemini\antigravity\brain\037d9d5e-ad86-47f1-8b1d-85f7998529af\scratch\phb2_raw.json',
    )
    args = ap.parse_args()

    doc = pymupdf.open(args.pdf)
    acfs = extract_acfs(doc)
    feats = extract_feats(doc)
    summaries = extract_spell_summaries(doc)
    spells = extract_spells(doc, summaries)

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    payload = {
        'meta': {
            'pdfPages': len(doc),
            'acfCount': len(acfs),
            'featCount': len(feats),
            'summaryCount': len(summaries),
            'spellCount': len(spells),
            'matchedSummaries': sum(1 for s in spells if s['shortDescription']),
        },
        'acfs': acfs,
        'feats': feats,
        'spells': spells,
    }
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    print(f"Extracted PHB II -> {args.out}")
    print(f"  ACFs   : {len(acfs)}")
    print(f"  Feats  : {len(feats)}")
    print(f"  Spells : {len(spells)} (summaries matched: {payload['meta']['matchedSummaries']}/{len(spells)})")
    print(f"  ACF list: {[a['title'] + ' (' + a['className'] + ')' for a in acfs]}")
    bad_lvl = [s['title'] for s in spells if not s['levelRaw'].strip()]
    bad_sch = [s['title'] for s in spells if not s['schoolRaw'].strip()]
    print(f"  Spell diagnostics: bad_lvl={len(bad_lvl)} {bad_lvl}, bad_sch={len(bad_sch)} {bad_sch}")
    for pn in ['Alter Fortune', 'Celerity', 'Celerity, Greater', 'Cloud of Knives', 'Dimension Hop', 'Kelpstrand', 'Legion of Sentinels', 'Mirror Image, Greater', 'Sonic Shield', 'Vertigo Field']:
        hit = next((s for s in spells if s['title'].lower() == pn.lower()), None)
        print(f"  PROBE {pn:22s} -> {'p.' + str(hit['page']) + ' | ' + hit['levelRaw'][:38] if hit else 'MISSING!'}")


if __name__ == '__main__':
    main()
