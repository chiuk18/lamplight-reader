"""Draws the demo document's pages (JPEG) and records every line's box, the same
shape the app gets from pdf.js for a real PDF. The text is written for this app;
the study in section 3 is a made-up example and says so on the page."""
import json, os
from PIL import Image, ImageDraw, ImageFont

W, H = 1240, 1754
M = 115
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"
BOLD = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"
ITAL = "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf"

PAGES = [
    [
        ("title", "Spacing Out Study Sessions:"),
        ("title", "Why Shorter, Repeated Reviews Beat Cramming"),
        ("note", "Demo document written for this app. The study in Section 3 is a made-up example."),
        ("h", "Abstract"),
        ("p", "Many students prepare for exams by reading the same notes for hours the night before. This habit feels productive, but it is one of the least efficient ways to learn. In this short paper we explain the spacing effect: the finding that people remember information longer when they review it in several short sessions spread over time, rather than in one long session. We describe why spacing works, show a simple example study, and give practical advice for busy learners."),
        ("h", "1. Introduction"),
        ("p", "Forgetting is not a sign of a weak memory. It is the normal way the brain clears out information that does not seem important. When we read something once, most of it fades within days. Each time we return to the same material, however, the memory becomes stronger and fades more slowly. The question for learners is therefore not whether to review, but when."),
    ],
    [
        ("h", "2. What the spacing effect is"),
        ("p", "The spacing effect describes a simple pattern: the same total study time produces better long-term memory when it is divided into separate sessions with gaps between them. Two hours spread across four days usually beats two hours in a single evening, even though the effort is identical."),
        ("p", "Researchers explain this with two ideas. First, a gap allows some forgetting to happen. When we review after a little forgetting, the brain has to work harder to rebuild the memory, and this extra effort makes the memory more durable. Second, studying on different days links the material to different contexts, which gives us more ways to find it later."),
        ("p", "Spacing works best when it is combined with retrieval practice, which means trying to recall the material from memory instead of simply rereading it. Closing the book and writing down the main points, or answering practice questions, are both forms of retrieval. Rereading feels easier, but that feeling of fluency can be misleading."),
    ],
    [
        ("h", "3. A simple example study"),
        ("p", "To make the idea concrete, imagine a class of 60 students who must learn 40 new vocabulary words. The class is split into two groups of 30. Both groups study for a total of 60 minutes."),
        ("p", "The massed group studies all 40 words in one 60-minute session on Monday. The spaced group studies the same words in three 20-minute sessions on Monday, Wednesday and Friday. In every session, both groups use flashcards and test themselves."),
        ("p", "One week after the last session, all students take the same surprise test. In this example, the spaced group recalls 74% of the words on average, while the massed group recalls 52%. Right after studying, however, the massed group actually felt more confident."),
        ("p", "This pattern is typical: cramming can help on a test the next morning, but much of what is learned disappears within a week. Spacing feels slower while you are doing it, yet it leaves far more knowledge behind."),
    ],
    [
        ("h", "4. Practical advice"),
        ("p", "Start reviewing early. A useful rule of thumb is to review new material one day after first learning it, then after three days, then after a week. Each successful recall allows the next gap to be longer."),
        ("p", "Keep sessions short and focused. Twenty minutes of active recall is often worth more than an hour of passive reading. Mixing several topics in one session can also help, because it forces you to decide which idea applies to each question."),
        ("h", "5. Limits and conclusion"),
        ("p", "Spacing is not magic. It requires planning, and it does not replace understanding: material that was never understood cannot be remembered well, no matter how it is scheduled. Still, for most learners, the cheapest improvement available is to take the hours they already spend studying and spread them out."),
    ],
]

STYLE = {
    "title": (BOLD, 50, 68, 0),
    "note": (ITAL, 27, 40, 18),
    "h": (BOLD, 40, 56, 28),
    "p": (FONT, 35, 53, 12),
}


def wrap(draw, text, font, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=font) <= width:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def main():
    out = []
    for n, blocks in enumerate(PAGES, start=1):
        img = Image.new("RGB", (W, H), (255, 255, 255))
        d = ImageDraw.Draw(img)
        y = 150
        items, texts = [], []
        for kind, text in blocks:
            path, size, lh, before = STYLE[kind]
            font = ImageFont.truetype(path, size)
            y += before
            lines = wrap(d, text, font, W - 2 * M) if kind != "title" else [text]
            for line in lines:
                x = M if kind != "title" else (W - d.textlength(line, font=font)) / 2
                d.text((x, y), line, font=font, fill=(25, 25, 25) if kind != "note" else (110, 110, 110))
                w = d.textlength(line, font=font)
                items.append({"s": line, "x": round(x / W, 5), "y": round((y + size * 0.05) / H, 5), "w": round(w / W, 5), "h": round(size * 1.12 / H, 5), "eol": True})
                texts.append(line)
                y += lh
            y += 6
        d.text((W / 2 - 8, H - 90), str(n), font=ImageFont.truetype(FONT, 24), fill=(140, 140, 140))
        img.save(os.path.join(ROOT, "assets", "demo", f"page-{n}.jpg"), quality=82, optimize=True)
        out.append({"page_no": n, "width": W, "height": H, "text": "\n".join(texts), "items": items})
        assert y < H - 120, f"page {n} overflows ({y})"
    with open(os.path.join(ROOT, "src", "lib", "demo", "pages.json"), "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("pages:", len(out))


main()
