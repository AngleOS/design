#!/usr/bin/env python3
"""slop-lint — fail published copy on the words and sentence shapes that make prose read as AI-made.

  slop-lint [--words FILE] PATH…      lint these files (directories: every .md/.mdx/.html/.htm/.txt under them)

The word and pattern list is the hub's no-slop skill (`.agents/skills/no-slop/SKILL.md`, from AngleOS/website#4's
research, `website/kb/No AI slop.md`) turned into a check: projects#947. It reads only the text a reader sees —
Markdown with its frontmatter, code blocks, code spans, link targets and HTML comments removed; HTML's text nodes,
`alt`, `title`, `aria-label`, `placeholder` and `<meta content>` (never `<script>`, `<style>`, `<code>`, `<pre>`) — so
a code identifier never trips it, and matches whole words, case-insensitively.

- **fail**: a word or phrase from the skill's Fail list (AI vocabulary, puffery, promotional and sales words, GOV.UK's
  words to avoid), negative parallelism ("not just X but Y"), a trailing ", ensuring…" clause, an emoji opening a
  heading or bullet. Any one fails the file.
- **warn**: words fine in one sense and slop in another ("deliver value", "key benefits", "seamless"), hidden verbs,
  uncited superlatives, apologetic or vague UI copy ("Submit", "Oops"), a corrective contrast ("days, not months") or
  a doubled negation ("No contract, no card."), Title Case headings (a word the page's prose capitalises mid-sentence
  is a name), more than one spaced em dash per 200 words. More than MAX_WARNINGS in one file fails it.

Each hit is printed as `path:line: fail|warn: <what> — <do instead>` with the sentence it came from. A Markdown or
text line holding `slop-lint: allow` (in a comment, with the reason) is skipped, and in HTML the element after such a
comment: the skill's single exceptions with a written reason. `--words FILE` adds a repo's own Fail phrases, one per
line (`#` comments; a line is a regex when wrapped in slashes).

A repo opts in by carrying this file as `AngleOS/<repo>/.github/scripts/slop-lint.py` and running it from its CI on its README,
landing pages or built HTML; `pj forms` keeps every copy identical to the hub's `bin/slop-lint`. Standard library only:
the copy runs on any runner with python3. Exit 1 when any file fails.
"""
import os, re, sys, unicodedata
from html.parser import HTMLParser
from pathlib import Path

MAX_WARNINGS = 3
EXTS = {".md", ".mdx", ".markdown", ".html", ".htm", ".txt"}
SKIP_DIRS = {".git", "node_modules", "vendor", "dist", ".next", "build", "out", "coverage", "__pycache__"}
ALLOW = "slop-lint: allow"


def words(label, fix, *ws):
    """One rule for a list of words and phrases: whole words, any case, a hyphen or space between a phrase's words."""
    alts = sorted((r"[\s-]+".join(map(re.escape, w.split())) for w in ws), key=len, reverse=True)
    return [(re.compile(r"(?<![\w-])(?:" + "|".join(alts) + r")(?![\w-])", re.I), label, fix)]


def pattern(label, fix, rx):
    return [(re.compile(rx, re.I), label, fix)]


FAIL = (
    words("AI vocabulary", "use the plain word, or cut it",
          "align with", "aligns with", "boasts", "boast", "bolstered", "bolster", "crucial",
          "deep dive", "delve", "delves", "delving", "enduring", "foster", "fosters", "fostering", "garner",
          "garnered", "interplay", "intricate", "intricacies", "meticulous", "meticulously", "pivotal", "showcases",
          "showcased", "showcasing", "to showcase", "tapestry", "testament", "vibrant", "to underscore")
    + pattern("AI vocabulary", "use the plain word, or cut it",
              r"\bunderscor(es|ed|ing) (the|how|its|that|this|our|their|why|a|an)\b")
    + pattern("AI vocabulary", "use the plain word, or cut it", r"(?:^|(?<=[.!?:]\s))additionally\b")
    + pattern("AI vocabulary", "say what it shows",
              r"\bhighlight(s|ed|ing)? (the |its |their |our )?(importance|need|role|value|significance|potential|"
              r"commitment|how)\b")
    + pattern("AI vocabulary", "name the field or market",
              r"\b(evolving|changing|shifting|competitive|digital|tech|technology|regulatory|business|AI|media|"
              r"political|security|threat|modern|current) landscape\b")
    + words("significance puffery", "state the fact; let the reader judge its weight",
            "stands as a", "stands as an", "stands as the", "serves as a", "serves as an", "serves as the",
            "is a testament", "a pivotal role", "underscores the importance",
            "reflects broader", "lasting impact", "setting the stage for", "sets the stage for", "represents a shift",
            "key turning point", "indelible mark", "deeply rooted")
    + words("promotional", "describe what it is or does",
            "valuable insights", "resonates with", "resonate with", "commitment to", "groundbreaking", "renowned",
            "nestled", "in the heart of", "diverse array", "rich history", "profound", "exemplify", "exemplifies",
            "in conclusion", "in summary")
    + words("sales word", "replace with a number, a name or a date a reader can check",
            "cutting-edge", "state-of-the-art", "world-class", "best-in-class", "next-generation", "next-gen",
            "innovative", "innovation")
    + words("GOV.UK word to avoid", "say what you actually do",
            "collaborate", "collaborates", "collaborating", "combat", "dialogue with", "ongoing dialogue",
            "open dialogue", "meaningful dialogue", "empower", "empowers",
            "empowering", "facilitate", "facilitates", "facilitating", "impactful", "incentivise", "incentivize",
            "leverage", "leverages", "leveraged", "leveraging", "liaise", "overarching", "robust", "streamline",
            "streamlines", "streamlined", "tackle", "tackles", "utilise", "utilize", "utilises", "utilizes",
            "utilising", "utilizing", "going forward", "in order to", "one-stop shop", "we pledge", "our pledge",
            "pledged to")
    + pattern("GOV.UK word to avoid", "say what changes, for whom",
              r"\bimpact(ed|ing)\b|\bimpacts? (the|your|our|their|how|people|users|customers|teams?|business(es)?)\b"
              r"|\b(will|could|can|may|might|would|to) (directly |negatively |positively )?impact\b")
    + pattern("GOV.UK word to avoid", "say what you will do",
              r"\b(we('re| are)?|is|are) (fully )?committed to\b|\bcommit(s|ted)? to (deliver|provid|help|ensur|"
              r"support|mak|build|excellen)")
    + pattern("GOV.UK word to avoid", "say what changes",
              r"\btransform(s|ed|ing)? (your|the way|how|our|their|teams?|business(es)?|organi[sz]ations?|work)\b"
              r"|\btransformative\b")
    + pattern("GOV.UK word to avoid", "say what causes what",
              r"\b(drive|drives|driving|drove) (growth|innovation|change|results|value|engagement|adoption|"
              r"efficiency|success|impact|transformation|outcomes)\b")
    + pattern("negative parallelism", "say what it is, once",
              r"\bnot (just|only|merely) [^.!?\n]{0,60}?\bbut\b|\bit'?s not [^.!?\n]{0,40}?\bit'?s\b|"
              r"\bno \w+, no \w+,? (just|only)\b|\bnot just [^.!?\n]{0,60}? (—|–|-{1,2}) ")
    + pattern("trailing participle clause", "end the sentence; make the claim its own sentence with its evidence",
              r", (ensuring|highlighting|underscoring|emphasi[sz]ing|reflecting|symboli[sz]ing|contributing|fostering|"
              r"cultivating|enhancing|showcasing)\b")
)

WARN = (
    pattern("vague object", "say what is delivered",
            r"\bdeliver(s|ed|ing)? (real |measurable |tangible |more |better |greater )?(value|results|outcomes|"
            r"improvements|experiences?|excellence|impact|success)\b")
    + pattern("\"key\"", "name the thing", r"\bkey (features?|benefits?|takeaways?|insights?|role|factors?|drivers?|"
                                           r"areas?|aspects?|elements?|components?|players?|priorities)\b")
    + pattern("\"solutions\"", "name what you sell", r"\b(end-to-end|innovative|our|complete|turnkey|tailored|holistic|"
                                                     r"comprehensive|integrated|custom) solutions?\b")
    + words("vague word", "say it concretely", "multifaceted", "quietly", "seamless", "seamlessly",
            "holistic", "synergy", "synergies", "elevate", "elevates", "supercharge", "unleash",
            "unlock", "unlocks", "game-changer", "game-changing", "revolutionize", "revolutionise", "effortless",
            "effortlessly")
    + words("plain-language swap", "use the short word: start, under, before, many, method",
            "commence", "commences", "in accordance with", "prior to", "numerous", "methodology")
    + pattern("hidden verb", "use the verb (\"analyse\", not \"conduct an analysis of\")",
              r"\b(conduct|perform|provide|make) (an?|the) \w+(tion|ment|sis) of\b")
    + pattern("uncited superlative", "cite it in the same sentence, or cut it",
              r"\b(unmatched|unparalleled|unrivaled|unrivalled|premier|industry-leading|market-leading|"
              r"best-of-breed)\b|\bthe leading\b|\btrusted by\b|\b(largest|biggest|fastest|best|most \w+)\b[^.!?]{0,40}"
              r"\bin the (world|industry|market)\b")
    + words("vague attribution", "link the source in the same sentence, or cut it",
            "experts say", "studies show", "research shows", "industry reports")
    + words("apologetic UI copy", "errors don't apologize: say what happened and what to do", "oops", "sorry",
            "unfortunately")
    # "…takes days, not months.", "A partner, not a vendor.", "Built for people, not for metrics.": ", not" and a short
    # foil (a noun phrase; "for", "by" or "with" when the clause has it too) ending a sentence of up to ~80 characters.
    # Not read: an instruction ("Use Castleton, not Pear", "Check state, not calls"), a foil that's a name, a pair of
    # participles ("Deleted, not rewritten"), and a sentence with code, a table cell or a parenthesis in it: what the
    # corpus run (projects#1050) showed are plain technical contrasts. The hit is the word before the comma and the foil.
    + pattern("corrective contrast", "say what it is; keep \"not Y\" only where a reader would otherwise assume Y",
              r"(?:^|(?<=[.!?:;—])\s)\s*[*_\"“]*(?![\s*_\"“]*(?:use|say|write|keep|lay|judge|follow|ban|check|move|name|put|"
              r"pick|choose|prefer|add|set|describe|link|cite|call|run|give|show|tell|make|label|count|ask|read|treat|"
              r"measure|test|fix|answer|state|list|mark|quote|sort|rank|review|report|expand|open)\b)[^.!?:;—\n()|¤]{0,70}?"
              r"(?P<hit>(?:\b(?P<prep>for|by|with)\s+(?:[\w'’-]+\s+){0,3}?)?\b(?![\w'’-]*ed,)"
              r"[\w'’-]+,\s+not\s+(?(prep)(?P=prep)\s+|(?!(?:yet|only|just|merely|even|necessarily|always|all|every|"
              r"quite|really|so|too|very|that|because|if|when|for|to|in|on|by|with|at|from|as|of|into|through|until|"
              r"since|about|after|before|here|there|now|again|once|ever|much|many|enough|least|exactly|how|what|why|"
              r"where|who|whether|it|ours|mine|yours|theirs|them|us)\b|[a-z]+ed[*_\"”]*(?:[.!?;:)]|\s—|\s*$)))"
              r"(?:(?:a|an|the|your|our|their|its|his|her|this|that|one|some|any|every|my)\s+)?(?-i:[a-z])[\w'’-]*"
              r"(?:\s+[\w'’-]+){0,2}[*_\"”]*)(?=[.!?]|\s*$)")
    # "No contract, no card.": the whole sentence, or the whole heading or badge; a longer list of noes is a list of
    # rules
    + pattern("doubled negation", "say what there is: \"Pay monthly; cancel any time.\"",
              r"(?:^|(?<=[.!?])\s)\s*[*_\"“]*(?-i:N)o\s+[\w'’-]+(?:\s+[\w'’-]+){0,2},\s+no\s+[\w'’-]+(?:\s+[\w'’-]+)"
              r"{0,2}[*_\"”]*(?:[.!?][*_\"”]*(?=\s|$)|\s*$)")
)

EMOJI_OPENER = re.compile(r"^\s*(#{1,6}\s+|[-*+]\s+|\d+\.\s+)(\*\*)?\s*([^\w\s`*\[(<\"'#])")
HEADING = re.compile(r"^\s*#{1,6}\s+(.+)", re.M)
MINOR = {"a", "an", "the", "and", "or", "but", "for", "nor", "of", "on", "in", "to", "at", "by", "with", "as", "vs",
         "from", "into", "via"}


STATUS = set("⚑✅❌⚠🟢🟡🔴🟠🔵⚪⚫⏳☐☑✓✔✗✘🚧")


def is_emoji(ch):
    """A decorative emoji; the traffic-light and tick marks of a status list are content."""
    return ch not in STATUS and (unicodedata.category(ch) == "So" or 0x1F000 <= ord(ch) <= 0x1FAFF
                                 or 0x2600 <= ord(ch) <= 0x27BF)


def heading_words(text):
    return [re.sub(r"['’]s$", "", w) for w in re.findall(r"[A-Za-z][\w'’-]*", text)]


def names_in(text):
    """The words a block of prose capitalises mid-sentence: names ("run it in Claude Code")."""
    return {w for s in re.split(r"(?<=[.!?:])\s+", text) for w in heading_words(s)[1:] if w[0].isupper()}


def title_case(text, names=frozenset()):
    """A heading of four or more words where every word but the short ones and the page's names is capitalised."""
    ws = heading_words(text)
    big = [w for w in ws if w.lower() not in MINOR and w not in names]
    return len(ws) >= 4 and len(big) >= 3 and all(w[0].isupper() for w in big) and not all(w.isupper() for w in big)


# ---------------------------------------------------------------- extraction: [(line, text)] blocks a reader sees
def markdown_blocks(src):
    """Paragraph-sized blocks of a Markdown file's prose, each with its first line; headings and list items are their
    own blocks. Frontmatter, fenced and indented code, HTML comments and tags, code spans and link targets go."""
    lines = src.splitlines()
    out, cur, start, fence, i = [], [], 0, None, 0
    if lines and lines[0].strip() == "---":                     # YAML frontmatter
        end = next((j for j in range(1, len(lines)) if lines[j].strip() in ("---", "...")), None)
        if end is not None:
            i = end + 1

    def flush():
        nonlocal cur
        if cur:
            out.append((start, " ".join(cur)))
        cur = []

    in_comment = False
    while i < len(lines):
        raw, n = lines[i], i + 1
        i += 1
        m = re.match(r"^\s*(`{3,}|~{3,})", raw)
        if fence:
            if m and m.group(1)[0] == fence[0] and len(m.group(1)) >= len(fence):
                fence = None
            continue
        if m:
            flush(); fence = m.group(1); continue
        if ALLOW in raw:
            flush(); continue
        line = raw
        if in_comment:
            if "-->" not in line:
                continue
            line, in_comment = line.split("-->", 1)[1], False
        line = re.sub(r"<!--.*?-->", " ", line)
        if "<!--" in line:
            line, in_comment = line.split("<!--", 1)[0], True
        if not line.strip():
            flush(); continue
        if re.match(r"^( {4}|\t)", line) and not cur and not re.match(r"^\s*([-*+]|\d+\.)\s", line):
            continue                                            # indented code block
        if re.match(r"^\s*(#{1,6}\s|[-*+]\s|\d+\.\s|>|\|)", line):
            flush()
        if not cur:
            start = n
        cur.append(clean_md(line))
        if re.match(r"^\s*(#{1,6}\s|\|)", line):
            flush()
    flush()
    return out


def clean_md(line):
    line = re.sub(r"^\s*(#{1,6}|[-*+]|\d+\.|>)\s+", "", line)   # heading, list and quote markers
    line = re.sub(r"(`+)(.+?)\1", " ¤ ", line)                  # code spans: a mark no phrase matches across
    line = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", line)      # [text](target) → text
    line = re.sub(r"\[([^\]]*)\]\[[^\]]*\]", r"\1", line)
    line = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", line)   # [[page|alias]] → alias
    line = re.sub(r"\[\[[^\]]*\]\]", " ¤ ", line)              # [[page]]: a page's name is a name
    line = re.sub(r"^\s*\[[^\]]+\]:\s*\S+.*$", " ", line)       # link reference definitions
    line = re.sub(r"<https?://[^>]*>|https?://\S+", " ¤ ", line)
    line = re.sub(r"</?[A-Za-z][^>]*>", " ", line)              # inline HTML tags
    return line


class _Text(HTMLParser):
    SKIP = {"script", "style", "code", "pre", "svg", "noscript", "template", "kbd", "samp"}
    BLOCK = {"p", "div", "section", "article", "header", "footer", "main", "nav", "li", "ul", "ol", "h1", "h2", "h3",
             "h4", "h5", "h6", "td", "th", "tr", "table", "blockquote", "figcaption", "button", "a", "label", "dt",
             "dd", "br", "option", "title", "summary"}
    ATTRS = ("alt", "title", "aria-label", "placeholder")

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.cur, self.start, self.skip, self.tags = [], [], 1, 0, []

    def flush(self):
        text = " ".join(self.cur).strip()
        if text:
            self.out.append((self.start, text, self.tags[-1] if self.tags else ""))
        self.cur = []

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
            return
        if tag in self.BLOCK:
            self.flush()
        if tag not in ("br",):
            self.tags.append(tag)
        line = self.getpos()[0]
        a = dict(attrs)
        for k in self.ATTRS:
            if a.get(k):
                self.out.append((line, a[k], tag))
        if tag == "meta" and a.get("content") and re.match(r"(description|og:|twitter:)",
                                                         a.get("name") or a.get("property") or ""):
            if not re.match(r"(og|twitter):(image|url|type|card|site|locale)", a.get("name") or a.get("property")):
                self.out.append((line, a["content"], "meta"))
        if tag == "input" and a.get("type") in ("submit", "button") and a.get("value"):
            self.out.append((line, a["value"], "button"))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag in self.SKIP:
            self.skip -= 1
        elif self.tags and self.tags[-1] == tag:
            self.tags.pop()

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skip = max(0, self.skip - 1)
            return
        if tag in self.BLOCK:
            self.flush()
        if tag in self.tags:
            while self.tags and self.tags.pop() != tag:
                pass

    def handle_data(self, data):
        if self.skip or not data.strip():
            return
        if not self.cur:
            self.start = self.getpos()[0] + (len(data) - len(data.lstrip("\n")) and data[:len(data) - len(
                data.lstrip())].count("\n"))
        self.cur.append(data.strip())

    def handle_comment(self, data):
        if ALLOW in data:
            self.flush()
            self.out.append((self.getpos()[0], None, "allow"))


def html_blocks(src):
    """(line, text, tag) for each rendered block of an HTML page; a `slop-lint: allow` comment drops the block after
    it on the same element."""
    p = _Text()
    p.feed(src)
    p.close()
    p.flush()
    out, allow = [], False
    for line, text, tag in p.out:
        if text is None:
            allow = True
            continue
        if not allow:
            out.append((line, re.sub(r"\s+", " ", text), tag))
        allow = False
    return out


# ---------------------------------------------------------------- checking
def sentence(text, pos):
    """The sentence of `text` around offset `pos`, trimmed to 160 characters."""
    starts = [m.end() for m in re.finditer(r"[.!?]\s+", text[:pos])]
    a = starts[-1] if starts else 0
    m = re.search(r"[.!?](\s|$)", text[pos:])
    b = pos + m.end() if m else len(text)
    s = text[a:b].strip()
    return s if len(s) <= 160 else s[:157] + "…"


def check_blocks(blocks, extra=()):
    """→ [(line, level, label, fix, sentence)] for blocks [(line, text, kind)], kind "heading", "item", "button" or
    "" (other prose)."""
    hits, prose_words, dashes, titled, fail = [], 0, [], [], FAIL + list(extra)
    names = set().union(*(names_in(text) for _, text, kind in blocks if kind != "heading"))
    for line, text, kind in blocks:
        for level, rules in (("fail", fail), ("warn", WARN)):
            for rx, label, fix in rules:
                for m in rx.finditer(text):
                    g = "hit" if "hit" in rx.groupindex else 0   # a rule's own part of a longer match
                    hits.append((line, level, f"{label} \"{m.group(g).strip()}\"", fix, sentence(text, m.start(g))))
        if kind == "button" and re.fullmatch(r"\s*submit\s*", text, re.I):
            hits.append((line, "warn", "\"Submit\" button", "say what it does (\"Save changes\")", text.strip()))
        if kind == "heading" and title_case(text, names):
            titled.append((line, text.strip()))
        prose_words += len(text.split())
        dashes += [(line, text, m.start()) for m in re.finditer(r"\s—\s", text)]
    if titled:                                                  # one warning a file, like the dashes below
        hits.append((titled[0][0], "warn", f"{len(titled)} Title Case heading{'s' * (len(titled) > 1)}",
                     "sentence case: capitalise the first word and names only", titled[0][1]))
    if dashes and len(dashes) > max(1, prose_words // 200):
        line, text, pos = dashes[0]
        hits.append((line, "warn", f"{len(dashes)} spaced em dashes in {prose_words} words",
                     "at most one per 200 words: use a full stop or a colon (not commas everywhere)",
                     sentence(text, pos)))
    return sorted(hits, key=lambda h: (h[0], h[1]))


def blocks_of(path, src):
    if path.suffix.lower() in (".html", ".htm"):
        return [(n, t, "heading" if re.fullmatch(r"h[1-6]|title", tag) else
                 "button" if tag == "button" else "") for n, t, tag in html_blocks(src)]
    if path.suffix.lower() == ".txt":
        return [(n + 1, line, "") for n, line in enumerate(src.splitlines()) if line.strip() and ALLOW not in line]
    out, lines = [], src.splitlines()
    for n, text in markdown_blocks(src):
        raw = lines[n - 1]
        if EMOJI_OPENER.match(raw) and is_emoji(EMOJI_OPENER.match(raw).group(3)):
            out.append((n, "", "emoji"))
        out.append((n, text, "heading" if re.match(r"^\s*#{1,6}\s", raw) else "item" if
                    re.match(r"^\s*([-*+]|\d+\.)\s", raw) else ""))
    return out


def lint_file(path, extra=()):
    """→ (hits, failed) for one file."""
    src = Path(path).read_text(encoding="utf-8", errors="replace")
    blocks = blocks_of(Path(path), src)
    hits = [(n, "fail", "emoji opening a heading or bullet", "no emoji in headings or bullets", "")
            for n, _, kind in blocks if kind == "emoji"]
    hits += check_blocks([b for b in blocks if b[2] != "emoji"], extra)
    if Path(path).suffix.lower() in (".html", ".htm"):
        for n, line in enumerate(src.splitlines(), 1):         # an emoji opening a heading's or list item's text
            m = re.search(r"<(h[1-6]|li)\b[^>]*>\s*(\S)", line)
            if m and is_emoji(m.group(2)):
                hits.append((n, "fail", "emoji opening a heading or bullet", "no emoji in headings or bullets", ""))
    warns = sum(1 for h in hits if h[1] == "warn")
    return sorted(hits, key=lambda h: (h[0], h[1])), any(h[1] == "fail" for h in hits) or warns > MAX_WARNINGS


def extra_rules(path):
    """A repo's own Fail phrases: one per line, `#` comments, /regex/ lines as regexes."""
    out = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.split(" #", 1)[0].strip() if not line.lstrip().startswith("#") else ""
        if len(line) > 2 and line.startswith("/") and line.endswith("/"):
            out += pattern("repo's own list", "see the repo's word list", line[1:-1])
        elif line:
            out += words("repo's own list", "see the repo's word list", line)
    return out


def files(paths):
    for p in map(Path, paths):
        if p.is_dir():
            for root, dirs, names in os.walk(p):
                dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
                yield from (Path(root) / n for n in sorted(names) if Path(n).suffix.lower() in EXTS)
        else:
            yield p


def main(argv):
    extra, paths = [], []
    it = iter(argv)
    for a in it:
        if a == "--words":
            extra += extra_rules(next(it))
        elif a in ("-h", "--help"):
            print(__doc__)
            return 0
        else:
            paths.append(a)
    if not paths:
        print(__doc__, file=sys.stderr)
        return 2
    missing = [p for p in paths if not Path(p).exists()]
    if missing:
        print(f"slop-lint: no such file: {', '.join(missing)}", file=sys.stderr)
        return 2
    failed = 0
    for f in files(paths):
        hits, bad = lint_file(f, extra)
        for n, level, what, fix, sent in hits:
            print(f"{f}:{n}: {level}: {what} — {fix}" + (f"\n    “{sent}”" if sent else ""))
        if bad:
            failed += 1
            warns = sum(1 for h in hits if h[1] == "warn")
            if warns > MAX_WARNINGS and not any(h[1] == "fail" for h in hits):
                print(f"{f}: fail: {warns} warnings (at most {MAX_WARNINGS} per file)")
    sys.stdout.flush()
    if failed:
        print(f"slop-lint: {failed} file(s) fail — see .agents/skills/no-slop in AngleOS/projects; a justified "
              f"exception carries `<!-- {ALLOW} <reason> -->` on its line (in HTML: just before its element)",
              file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
