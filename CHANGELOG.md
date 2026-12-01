# Changelog

## 0.7.2

- **A line no longer falls apart into its words on a big screen.** On a 1920x1080 picture a line of dialogue or a title could be translated in pieces that lay over each other and over the original. When the text detector sees the line as one, it is now read as one.
- **Typed dialogues are translated to the end.** A line that was caught while it was still appearing letter by letter could stay cut off: the plugin now looks again soon after the text grows, reads it again, and replaces the unfinished translation.
- **A short task or counter at the right edge of the screen** grows to the left when its translation is longer, instead of wrapping onto two lines.

## 0.7.1

- **Dialogue boxes are translated whole.** Three lines of a dialogue with wide line spacing, often with a short last line or words picked out in another colour, could fall apart: the last line was translated on its own ("of course." came out as "course"), or a paragraph broke into many pieces. Lines of one paragraph now stay together when the letters, the left edge and the sentence say so; menus keep their separate items.
- **A few highlighted words no longer colour the whole translation:** white text stays white.

## 0.7.0

- **The translation is the size of the original.** The plugin now measures the capital letters of the original in the picture and sets the translation so that its capitals are as tall. Before, the size came from the box around the text, which is taller than the letters by a different amount in every game: the same menu could get translations too small or too big. Where the letters cannot be told apart, the box is used as before.

## 0.6.5

- **A simpler panel for players:** the diagnostics (found blocks, recordings, saved frames) and the numbers of the engine are hidden. Press the version at the bottom of the panel seven times to show or hide them.
- The button that clears the memory of translations moved to *Advanced*.

## 0.6.4

- **Translations no longer come out huge** over one-line hints on a busy picture: the size of the letters is limited by the box of the original line, and a longer translation is set a little smaller before the plate grows.
- A button picture is found also when something dark lies just behind it (a hint over the scene of a game).

## 0.6.3

- **Button pictures stay visible.** A hint such as "(A) Select" or "Drop left: [LB]" gets a plate over the words only: the plugin looks for a mark right next to a one-line text (the picture of a button, an icon) and keeps the plate and its cover off it. Next to such a mark the translation grows to the free side, or is set a little smaller.

## 0.6.2

- **The plugin no longer reads its own plates** (the frames of the screen hold them): a line whose letters and digits take turns ("Bawa no3nuin!", "6epe3H9", a Ukrainian plate read as English) is not text, and a new piece of text found inside a plate that is drawn over the game is the plate, not a text of the game. Before, such readings made new elements and new plates over paragraphs.
- **Windows with long paragraphs (a story, a log, a description) are less noisy:** one text has one plate. A paragraph that is found at several sizes (the paragraph, its lines, a piece of a line) no longer gets a plate for each: the part that is inside a bigger plate and has its words goes, and so do broken pieces ("and cattlac", "ta An a") and the worse of two readings of the same text. On a test window of paragraphs (scrolled, closed, opened again) the extra plates of the regression set went from 164 to 131 with the same recall.
- **Recordings for the developer:** the last 12 (400 MB together, 7 days) are kept instead of 2. The limit of 2 removed recordings before they were looked at.

## 0.6.1

- **Fix (0.5.5-0.6.0): the frames of the game were lost after the translator was restarted while the game ran.** The helper removed the shared frame file when it stopped; a game that was running kept writing into the removed file, so the next start found no frames and fell back to the whole screen (with the plates and the Steam interface in it: stale plates, text of the Steam interface read). The file is no longer removed, and the Vulkan layer now notices when its file was removed or replaced and opens it again (a game started with this version recovers by itself; a game that is running now needs one restart).
- A panel hint (in orange) when the game frames are not available and the whole screen is read.
- Frames of the screen: a change of the picture is looked for in the picture without our own plates, and a clean picture is asked for within a second of a big change (before: up to 3.5 s), so stale plates go sooner.

## 0.6.0 (the first version prepared for the Decky store)

- **Interface in 13 languages** (English, Ukrainian, Russian, German, French, Spanish, Italian, Brazilian Portuguese, Polish, Turkish, Chinese, Japanese, Korean). The language follows Steam; a picker in *Advanced* changes it. The translations are machine-assisted and not yet reviewed by native speakers.
- **57 languages to translate into** (every language that has a local model); names of languages come in the language of the interface. A first start translates into the language of Steam.
- **Private by default:** a new install uses the local translator only. *Smart* and *Online* send the recognised text to Google Translate / MyMemory and are chosen by the player; the panel says so. Existing installs keep their choice and the Ukrainian interface.
- Store packaging: `plugin.json` (no debug flag), README (English, Ukrainian), `THIRD_PARTY_NOTICES.md`, `docs/BUILDING.md`, a build workflow, the store image.
- What the plugin keeps on the device is limited and can be cleared from the panel (recordings, memory of translations); see the README.

## 0.5.x

- A modern text reader (PP-OCR) in two workers of its own; plates that follow scrolling text and lines cut by the edge of a window; faster first reading of a new screen; memory of translations per game with a glossary; frame-rate guard; fewer wrong plates.

## 0.4.x and earlier

- Automatic mode, the local translator (Bergamot), the Vulkan layer for clean game frames, screen mapping, per-profile effort.
