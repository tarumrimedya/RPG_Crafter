#!/usr/bin/env python3
"""
Stage 1 PDF Extractor for D&D 3.5e Spell Compendium (`Rule Books/Spell_Compendium.pdf`).
Extracts:
  1. Renamed Spells map (pp. 5-6) -> aliases
  2. Chapter 1 Spell Descriptions (pp. 6 bottom - 244, 3-column order) -> raw spells
  3. Chapter 2 Spell Lists (pp. 245 - 270, 2-column order) -> concise official summaries
  4. Appendix Domain Spells & Planar Domains (pp. 271 - 285, 2-column order) -> domains & ladders
Writes intermediate JSON to the artifact scratch path (or --out CLI argument).
"""

import argparse
import json
import os
import re
import sys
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


def fix_stat_key_kerning(s: str) -> str:
    # Fix Wizards PDF kerning gaps after first 2 letters of stat-block labels (`Le vel:`, `Ca sting Time:`, etc.)
    pairs = (
        (r'\bLe\s+vel\s*:', 'Level:'),
        (r'\bCo\s+mponents?\s*:', 'Components:'),
        (r'\bCa\s+sting\s+Ti\s*me\s*:', 'Casting Time:'),
        (r'\bCa\s+sting\s+Time\s*:', 'Casting Time:'),
        (r'\bRa\s+nge\s*:', 'Range:'),
        (r'\bTa\s+rgets?\s*:', lambda m: m.group(0).replace(' ', '')),
        (r'\bAr\s+ea\s*:', 'Area:'),
        (r'\bEf\s+fect\b', 'Effect'),
        (r'\bDu\s+ration\s*:', 'Duration:'),
        (r'\bSa\s+ving\s+Th\s*row\s*:', 'Saving Throw:'),
        (r'\bSp\s+ell\s+Res\s*istance\s*:', 'Spell Resistance:'),
    )
    for pat, repl in pairs:
        s = re.sub(pat, repl, s)
    return s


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
    s = fix_stat_key_kerning(s)
    s = re.sub(r'[ \t]+', ' ', s)
    return s.strip()


def norm_key(name: str) -> str:
    s = norm_text(name).replace('\u2020', '').strip().lower()
    s = re.sub(r'\s+', ' ', s)
    return s


def join_prose_lines(lines_with_meta) -> str:
    """Join wrapped PDF lines into clean paragraphs while de-hyphenating line breaks."""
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
        # New paragraph when vertical gap > 15pt OR line is visibly paragraph-indented (~8-14pt relative to base_x) after sentence end
        is_new_para = False
        if prev_y is not None and (dy > 14.5 or (dy < -20 and prev_end_punct)):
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


def page_col_lines(page, pno_zero: int, col_cuts, y_min=0.0, y_max=9999.0, strip_sup=False):
    """Return sorted lines grouped by column for a PDF page."""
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
            if 'Alchemy-Gold' in f0 or 'FRFellType' in f0 or 'IndecisionLines' in f0:
                continue
            if sz0 >= 17.5:
                # Section / drop-cap letters / RENAMED SPELLS / CHAPTER titles
                raw_t = norm_text(''.join(s['text'] for s in spans if 'IndecisionLines' not in s['font']))
                if raw_t.startswith('Illus.') or len(raw_t) <= 3 or raw_t in ('CHAPTER 1', 'CHAPTER 2', 'RENAMED SPELLS'):
                    continue
                if 'X-Files' in f0:
                    continue
            if strip_sup:
                raw_txt = ''.join(s['text'] for s in spans if s['size'] >= 7.2 and 'IndecisionLines' not in s['font'])
            else:
                raw_txt = ''.join(s['text'] for s in spans if 'IndecisionLines' not in s['font'])
            txt = norm_text(raw_txt)
            txt = re.sub(r'\bp+q{4,}r+s*\b', '', txt, flags=re.I).strip()
            if not txt or txt.startswith('Illus.'):
                continue
            col = 0
            for idx, cut in enumerate(col_cuts):
                if x0 >= cut:
                    col = idx + 1
            first_non_num_font = spans[0]['font']
            if len(spans) > 1 and re.match(r'^\d+\s*$', spans[0]['text']):
                first_non_num_font = spans[1]['font']
            out.append({
                'page': pno_zero + 1,
                'col': col,
                'x0': round(x0, 2),
                'y0': round(y0, 2),
                'font': f0,
                'leadFont': first_non_num_font,
                'size': round(sz0, 2),
                'text': txt,
            })
    out.sort(key=lambda r: (r['col'], round(r['y0'], 1), r['x0']))
    return out


def extract_renamed_spells(doc) -> dict:
    """Parse Previous Name -> Present Name pairs from pages 5-6 (0-based 4-5)."""
    pairs = []
    for pno, ymin, ymax in [(4, 520.0, 740.0), (5, 35.0, 360.0)]:
        lines = []
        for b in doc[pno].get_text('dict')['blocks']:
            if 'lines' not in b:
                continue
            for l in b['lines']:
                x0, y0 = l['bbox'][0], l['bbox'][1]
                if y0 < ymin or y0 > ymax or x0 < 55 or x0 > 550:
                    continue
                f0 = l['spans'][0]['font']
                if 'Pterra' in f0 or 'Alchemy' in f0:
                    continue
                txt = norm_text(''.join(s['text'] for s in l['spans']))
                if not txt or 'Previous Name' in txt or 'Present Name' in txt:
                    continue
                lines.append({'x0': x0, 'y0': y0, 'txt': txt})
        # Split into left panel (x < 305) and right panel (x >= 305)
        for is_right in (False, True):
            panel = [ln for ln in lines if (ln['x0'] >= 305) == is_right]
            split_x = 435 if is_right else 185
            # Group by row y (within 2.5pt)
            panel.sort(key=lambda r: (round(r['y0'] / 2.5), r['x0']))
            rows = []
            for ln in panel:
                if rows and abs(rows[-1]['y'] - ln['y0']) <= 3.5:
                    rows[-1]['items'].append(ln)
                else:
                    rows.append({'y': ln['y0'], 'items': [ln]})
            for row in rows:
                left_parts = [it['txt'] for it in row['items'] if it['x0'] < split_x]
                right_parts = [it['txt'] for it in row['items'] if it['x0'] >= split_x]
                if left_parts and right_parts:
                    prev = ' '.join(left_parts).strip()
                    pres = ' '.join(right_parts).strip()
                    if 'version of this spell' in pres.lower() or 'handbook has been' in pres.lower():
                        continue
                    pairs.append((prev, pres))
    # Explicit footnote on p.6 ("righteous fury -> The version of this spell from the Miniatures Handbook has been renamed rhino's rush")
    pairs.append(('righteous fury', "rhino's rush"))
    renamed_map = {}
    for prev, pres in pairs:
        if prev.lower() in ('previous name', 'renamed spells') or pres.lower() == 'present name':
            continue
        k = norm_key(pres)
        renamed_map.setdefault(k, [])
        if prev not in renamed_map[k]:
            renamed_map[k].append(prev)
    return renamed_map


def is_spell_title_line(ln) -> bool:
    return (
        'Pterra' in ln['font']
        and 12.2 <= ln['size'] <= 15.5
        and len(ln['text']) >= 2
        and ln['text'] == ln['text'].upper()
        and not ln['text'].startswith('RENAMED SPELLS')
        and not re.match(r'^\d+(ST|ND|RD|TH)-LEVEL\b', ln['text'])
    )


def parse_spells_chapter1(doc):
    """Extract all Chapter 1 spells from p.6 bottom + pp.7-244 (0-based 5..243)."""
    stream = []
    for pno in range(5, 244):
        # Even PDF page numbers (1-based 6, 8, ... => pno odd) use cuts [224, 389]
        # Odd PDF page numbers (1-based 7, 9, ... => pno even) use cuts [198, 363]
        cuts = [224.0, 389.0] if (pno % 2 == 1) else [198.0, 363.0]
        ymin = 380.0 if pno == 5 else 0.0
        lines_p = page_col_lines(doc[pno], pno, cuts, y_min=ymin)
        if pno == 168:
            lines_p = [ln for ln in lines_p if not (ln['x0'] < 363.0 and ln['y0'] >= 435.0)]
        stream.extend(lines_p)

    # Find indices in stream that start a spell (title block followed within 1-4 lines by School or Level:)
    starts = []
    i = 0
    n = len(stream)
    while i < n:
        if is_spell_title_line(stream[i]):
            j = i + 1
            while j < n and is_spell_title_line(stream[j]) and stream[j]['col'] == stream[i]['col'] and stream[j]['page'] == stream[i]['page'] and abs(stream[j]['y0'] - stream[j - 1]['y0']) <= 22.0:
                j += 1
            # Validate lookahead line(s) look like School or Level:
            look = [stream[k]['text'] for k in range(j, min(n, j + 4))]
            has_school_or_level = any(SCHOOLS_RX.match(t) or t.lower().startswith('level:') for t in look)
            if has_school_or_level:
                starts.append((i, j))
                i = j
                continue
        i += 1

    spells = []
    for idx, (s_start, h_start) in enumerate(starts):
        s_end = starts[idx + 1][0] if (idx + 1) < len(starts) else n
        title = ' '.join(stream[k]['text'] for k in range(s_start, h_start)).strip()
        # Normalize ALL CAPS title nicely into Title Case (keep lowercase articles/prepositions internal)
        body_lines = stream[h_start:s_end]
        if not body_lines:
            continue

        # Parse header (school + [descriptors] + stat keys) vs prose
        k_idx = 0
        school_parts = []
        # Gather school / subschool / [Descriptor] lines before first Stat Key (`Level:` / `Components:` / etc.)
        while k_idx < len(body_lines):
            ln = body_lines[k_idx]
            if STAT_KEYS_RX.match(ln['text']):
                break
            if k_idx < 4 and ('Semibold' not in ln['font'] or ln['text'].startswith('[')):
                school_parts.append(ln['text'])
                k_idx += 1
            else:
                break

        school_str = ' '.join(school_parts).strip()
        meta = {
            'title': title,
            'page': stream[s_start]['page'],
            'schoolRaw': school_str,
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
        last_key_y = None
        last_key_col = None
        last_key_page = None
        prose_start = k_idx
        while k_idx < len(body_lines):
            ln = body_lines[k_idx]
            m = STAT_KEYS_RX.match(ln['text'])
            if m:
                kname = KEY_MAP[m.group(1).lower()]
                cur_key = kname
                meta[cur_key] = m.group(2).strip()
                last_key_y = ln['y0']
                last_key_col = ln['col']
                last_key_page = ln['page']
                k_idx += 1
                prose_start = k_idx
                continue
            # Wrapped continuation line of active stat-block key?
            if cur_key is not None:
                same_col = (ln['page'] == last_key_page and ln['col'] == last_key_col)
                dy = (ln['y0'] - last_key_y) if same_col else 0.0
                is_italic = 'MediumIt' in ln['font']
                next_is_stat = (k_idx + 1 < len(body_lines)) and bool(STAT_KEYS_RX.match(body_lines[k_idx + 1]['text']))
                # Continuation lines are non-italic (or an italic spell cross-ref immediately followed by another stat key)
                if (not is_italic or next_is_stat) and ((not same_col and ln['y0'] < 90) or (0 < dy <= 14.5)):
                    # Careful: if it's after Spell Resistance/Duration/Saving Throw and gap >= 15pt, it's already prose
                    meta[cur_key] = (meta[cur_key] + ' ' + ln['text']).strip()
                    last_key_y = ln['y0']
                    last_key_col = ln['col']
                    last_key_page = ln['page']
                    k_idx += 1
                    prose_start = k_idx
                    continue
            break

        prose_lines = body_lines[prose_start:]
        # Separate leading flavor italic paragraph (only if there is ALSO non-italic mechanical prose after it)
        first_non_italic = next((p_i for p_i, r in enumerate(prose_lines) if 'MediumIt' not in r['font']), None)
        flavor_text = ''
        mech_lines = prose_lines
        if first_non_italic is not None and first_non_italic > 0:
            # Verify the italic lines precede non-italic body (standard D&D flavor intro)
            lead_italics = prose_lines[:first_non_italic]
            # Check gap after last italic line or distinct transition
            flavor_text = join_prose_lines(lead_italics)
            mech_lines = prose_lines[first_non_italic:]

        full_text = join_prose_lines(prose_lines)
        mech_text = join_prose_lines(mech_lines) if mech_lines else full_text

        # Known Wizards SpC print omissions (verified from Chapter 2 Spell Lists pp. 251-267)
        t_up = title.upper()
        if t_up == 'SARCOPHAGUS OF STONE' and not meta['levelRaw']:
            meta['levelRaw'] = 'Cleric 6'
        elif t_up == 'IRON BONES' and not meta['schoolRaw']:
            meta['schoolRaw'] = 'Transmutation'
        elif t_up == 'PLANAR TOLERANCE' and not meta['schoolRaw']:
            meta['schoolRaw'] = 'Abjuration'

        spells.append({
            **meta,
            'flavor': flavor_text,
            'mechText': mech_text,
            'text': full_text,
        })
    return spells


def extract_spell_list_summaries(doc) -> dict:
    """Extract concise 1-line spell summaries from Chapter 2 Spell Lists (pp. 245-270, 0-based 244..269)."""
    summaries = {}
    stream = []
    for pno in range(244, 270):
        # Chapter 2 is 2-column (split ~290)
        ymin = 460.0 if pno == 244 else 0.0
        stream.extend(page_col_lines(doc[pno], pno, [285.0], y_min=ymin, strip_sup=True))

    cur_name = None
    cur_desc = []
    for ln in stream:
        if 'Pterra' in ln['font']:
            if cur_name and cur_desc:
                summaries.setdefault(norm_key(cur_name), merge_lines(cur_desc))
            cur_name = None
            cur_desc = []
            continue
        is_lead_bold = 'Semibold' in ln['leadFont']
        m = re.match(r'^([^:]{2,55}):\s*(.+)$', ln['text']) if is_lead_bold else None
        if m:
            if cur_name and cur_desc:
                cleaned_desc = re.sub(r'\s+(?:Abj(?:ur)?|Conj|Div|Ench|Evoc|Illus|Necro|Trans|Univ)\s*$', '', merge_lines(cur_desc)).strip()
                summaries.setdefault(norm_key(cur_name), cleaned_desc)
            cur_name = m.group(1).strip().replace('\u2020', '').strip()
            cur_desc = [m.group(2).strip()]
        elif cur_name:
            cur_desc.append(ln['text'])
    if cur_name and cur_desc:
        cleaned_desc = re.sub(r'\s+(?:Abj(?:ur)?|Conj|Div|Ench|Evoc|Illus|Necro|Trans|Univ)\s*$', '', merge_lines(cur_desc)).strip()
        summaries.setdefault(norm_key(cur_name), cleaned_desc)
    return summaries


def extract_domains(doc) -> list:
    """Extract Appendix Domain Spells & Planar Domains (pp. 271-285, 0-based 270..284)."""
    stream = []
    for pno in range(270, 285):
        # On p. 285, stop before SOURCES banner at y=266 while keeping both col 0 and col 1 Mechanus Domain Spells (y < 235)
        ymax = 235.0 if pno == 284 else 9999.0
        stream.extend(page_col_lines(doc[pno], pno, [282.0], y_max=ymax, strip_sup=True))

    domains = []
    cur_dom = None
    mode = None  # 'meta' | 'spells'
    cur_lvl = 1
    cur_spell = None

    def flush_spell():
        nonlocal cur_spell
        if cur_dom and cur_spell:
            cur_spell['summary'] = merge_lines(cur_spell['summaryParts'])
            del cur_spell['summaryParts']
            cur_dom['spells'].append(cur_spell)
            cur_spell = None

    def flush_domain():
        nonlocal cur_dom
        flush_spell()
        if cur_dom:
            cur_dom['grantedPower'] = merge_lines(cur_dom['gpParts'])
            cur_dom['requirement'] = merge_lines(cur_dom['reqParts'])
            del cur_dom['gpParts']
            del cur_dom['reqParts']
            domains.append(cur_dom)
            cur_dom = None

    for ln in stream:
        txt = ln['text']
        if 'Pterra' in ln['font'] and 'domain spells' in txt.lower() and not re.match(r'^THE\s+', txt, re.I):
            flush_spell()
            mode = 'spells'
            continue
        if 'Pterra' in ln['font'] and ln['size'] >= 13.0 and txt.endswith(' DOMAIN'):
            flush_domain()
            raw_d = txt[:-7].strip()
            dname = ' '.join(w.capitalize() for w in raw_d.split())
            cur_dom = {
                'name': dname,
                'page': ln['page'],
                'requirement': '',
                'grantedPower': '',
                'reqParts': [],
                'gpParts': [],
                'spells': [],
            }
            mode = 'meta'
            cur_lvl = 1
            continue
        if not cur_dom:
            continue
        if mode == 'meta':
            if re.match(r'^Requirement\s*:', txt, re.I):
                cur_dom['reqParts'].append(re.sub(r'^Requirement\s*:\s*', '', txt, flags=re.I))
                cur_dom['_lastMeta'] = 'req'
            elif re.match(r'^Granted Powers?\b', txt, re.I):
                cur_dom['gpParts'].append(re.sub(r'^Granted Powers?\s*(?:\((Ex|Su|Sp)\))?\s*:\s*', lambda m: f'({m.group(1)}) ' if m.group(1) else '', txt, flags=re.I))
                cur_dom['_lastMeta'] = 'gp'
            else:
                if cur_dom.get('_lastMeta') == 'req':
                    cur_dom['reqParts'].append(txt)
                else:
                    cur_dom['gpParts'].append(txt)
        elif mode == 'spells':
            # Format: "1 Make Whole: desc" or (rare missing colon after dagger) "3 Blacklight† Create..." or planar 2nd spell
            m = re.match(r'^(?:([1-9])\s+)?([^:\u2020]{2,50}\u2020?):\s*(.+)$', txt)
            if not m:
                m = re.match(r'^(?:([1-9])\s+)?([^\u2020:]{2,50})\u2020\s+(.+)$', txt)
            if m and (m.group(1) is not None or 'Semibold' in ln['leadFont']):
                flush_spell()
                if m.group(1):
                    cur_lvl = int(m.group(1))
                sp_name = m.group(2).replace('\u2020', '').strip()
                cur_spell = {
                    'level': cur_lvl,
                    'name': sp_name,
                    'summaryParts': [m.group(3).strip()],
                }
            elif cur_spell:
                cur_spell['summaryParts'].append(txt)
    flush_domain()
    for d in domains:
        d.pop('_lastMeta', None)
    return domains


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pdf', default=r'Rule Books\Spell_Compendium.pdf')
    ap.add_argument(
        '--out',
        default=r'C:\Users\tarum\.gemini\antigravity\brain\037d9d5e-ad86-47f1-8b1d-85f7998529af\scratch\spc_raw.json',
    )
    args = ap.parse_args()

    doc = pymupdf.open(args.pdf)
    renamed = extract_renamed_spells(doc)
    spells = parse_spells_chapter1(doc)
    summaries = extract_spell_list_summaries(doc)
    domains = extract_domains(doc)

    # Attach aliases + concise summaries
    matched_sum = 0
    matched_alias = 0
    for sp in spells:
        k = norm_key(sp['title'])
        sp['shortDescription'] = summaries.get(k, '')
        if sp['shortDescription']:
            matched_sum += 1
        sp['renamedFrom'] = renamed.get(k, [])
        if sp['renamedFrom']:
            matched_alias += 1

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    payload = {
        'meta': {
            'pdfPages': len(doc),
            'spellCount': len(spells),
            'summaryCount': len(summaries),
            'matchedSummaries': matched_sum,
            'renamedAliasTargets': len(renamed),
            'matchedAliases': matched_alias,
            'domainCount': len(domains),
        },
        'renamedMap': renamed,
        'spells': spells,
        'domains': domains,
    }
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    print(f"Extracted Spell Compendium -> {args.out}")
    print(f"  Spells            : {len(spells)}")
    print(f"  Spell Summaries   : {len(summaries)} (matched {matched_sum}/{len(spells)})")
    print(f"  Renamed Aliases   : {len(renamed)} entries (matched {matched_alias} spells)")
    print(f"  Appendix Domains  : {len(domains)}")

    probe_names = [
        'BENIGN TRANSPOSITION', 'ORB OF FORCE', 'CONVICTION', 'VIGOR, LESSER',
        'NERVESKITTER', 'ASSAY SPELL RESISTANCE', 'BITE OF THE WEREBEAR',
        'RECITATION', 'RESIST ENERGY, MASS', 'WRAITHSTRIKE', 'HEART OF STONE',
    ]
    by_title = {s['title'].upper(): s for s in spells}
    for pn in probe_names:
        hit = by_title.get(pn)
        print(f"  PROBE {pn:24s} -> {'FOUND p.' + str(hit['page']) + ' | ' + hit['levelRaw'][:38] if hit else 'MISSING!'}")


if __name__ == '__main__':
    main()
