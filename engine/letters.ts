// How tall the letters of a piece of text are, measured from their pixels. The boxes of the readers are taller than the letters (by a little or by
// half, it depends on the font, on an outline and on the picture behind), so a size of the translation taken from a box floats and is often too big.
// The pixels that stand out are grouped into connected pieces (letters, or letters that touch), the pieces that sit on one baseline are taken, and the
// tallest of those are the capitals. What the text is made of says which height was found ("amazing" has no capital and no tall letter).

export interface Letters {
    /** The height of the capital letters, in pixels of the picture */
    cap: number
    /** How many lines of text it was found in */
    lines: number
}

interface Box { x: number; y: number; w: number; h: number }
interface Piece { top: number; bottom: number; w: number; h: number; weight: number }

/** The height of a small letter without strokes up ("a", "e", "o") against the capitals, in most fonts of games */
const SMALL_SHARE = 0.72
// Letters (and digits) that are about as tall as a capital
const TALL = /[\p{Lu}\p{N}bdfhklßб]/u
/** A picture of a text wider than this is not looked at whole: the letters of its left part say enough */
const MAX_WIDTH = 900

/**
 * The pixels that stand out from what is around them, lighter (or darker) than it. `inner` is the box of the text inside the picture (what is around it
 * does not say how bright its letters are: a small light panel on a dark scene), `behind` the brightness behind the text.
 */
function inkOf(luma: Uint8Array, w: number, h: number, radius: number, light: boolean, inner: Box, behind: number): Uint8Array {
    // the quantiles of the box of the text: how far the letters can be from the usual brightness
    const histogram = new Uint32Array(256)
    let total = 0
    for (let y = inner.y; y < inner.y + inner.h; y++) for (let x = inner.x; x < inner.x + inner.w; x++) { histogram[light ? luma[y * w + x] : 255 - luma[y * w + x]]++; total++ }
    const quantile = (share: number): number => {
        let sum = 0
        for (let v = 0; v < 256; v++) { sum += histogram[v]; if (sum >= total * share) return v }
        return 255
    }
    const middle = Math.min(quantile(0.5), Math.max(0, light ? behind : 255 - behind))
    const top = quantile(0.98)
    const spread = top - middle
    const mask = new Uint8Array(w * h)
    if (spread < 24) return mask
    const floor = middle + spread * 0.42
    const contrast = Math.max(18, spread * 0.22)
    const stride = w + 1
    const integral = new Float64Array(stride * (h + 1))
    for (let y = 0; y < h; y++) {
        let row = 0
        for (let x = 0; x < w; x++) {
            row += light ? luma[y * w + x] : 255 - luma[y * w + x]
            integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + row
        }
    }
    for (let y = 0; y < h; y++) {
        const y0 = Math.max(0, y - radius), y1 = Math.min(h - 1, y + radius)
        for (let x = 0; x < w; x++) {
            const value = light ? luma[y * w + x] : 255 - luma[y * w + x]
            if (value < floor) continue
            const x0 = Math.max(0, x - radius), x1 = Math.min(w - 1, x + radius)
            const sum = integral[(y1 + 1) * stride + x1 + 1] - integral[y0 * stride + x1 + 1] - integral[(y1 + 1) * stride + x0] + integral[y0 * stride + x0]
            if (value - sum / ((x1 - x0 + 1) * (y1 - y0 + 1)) >= contrast) mask[y * w + x] = 1
        }
    }
    return mask
}

/** The connected pieces of the mask (touching also by a corner) that can be letters of a line `line` pixels high; `highest`: the tallest a letter can be. */
function piecesOf(mask: Uint8Array, w: number, h: number, line: number, highest: number): Piece[] {
    const seen = new Uint8Array(w * h)
    const stack = new Int32Array(w * h)
    const pieces: Piece[] = []
    for (let start = 0; start < w * h; start++) {
        if (!mask[start] || seen[start]) continue
        let size = 0
        stack[size++] = start
        seen[start] = 1
        let x0 = w, x1 = 0, y0 = h, y1 = 0, area = 0
        while (size > 0) {
            const at = stack[--size]
            const x = at % w, y = (at - x) / w
            area++
            if (x < x0) x0 = x
            if (x > x1) x1 = x
            if (y < y0) y0 = y
            if (y > y1) y1 = y
            for (let dy = -1; dy <= 1; dy++) {
                const ny = y + dy
                if (ny < 0 || ny >= h) continue
                for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx
                    if (nx < 0 || nx >= w) continue
                    const next = ny * w + nx
                    if (mask[next] && !seen[next]) { seen[next] = 1; stack[size++] = next }
                }
            }
        }
        const pw = x1 - x0 + 1, ph = y1 - y0 + 1
        if (area < 5 || ph < Math.max(4, line * 0.22) || ph > highest) continue
        // a bar (a line of the interface, an edge of a panel) and what runs out of the picture of the text are not letters
        if (pw > ph * 2 && area > pw * ph * 0.85) continue
        if (y0 === 0 || y1 === h - 1) continue
        pieces.push({ top: y0, bottom: y1 + 1, w: pw, h: ph, weight: Math.min(pw, ph * 2.5) })
    }
    return pieces
}

const median = (values: number[]): number => { const s = values.slice().sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }

/** The baselines of the pieces (at most `count`, the ones most letters sit on) and the height of the capitals on each. */
function capsOf(pieces: Piece[], line: number, count: number, tall: boolean): { cap: number; lines: number; score: number } | null {
    const tolerance = Math.max(1, Math.round(line * 0.07))
    const taken: number[] = []
    const caps: number[] = []
    let score = 0
    let best = 0
    while (taken.length < count) {
        const free = pieces.filter(p => !taken.some(b => Math.abs(b - p.bottom) < line * 0.6))
        const sitting = (bottom: number) => pieces.reduce((sum, p) => sum + (Math.abs(p.bottom - bottom) <= tolerance ? p.weight : 0), 0)
        let base = -1
        let weight = 0
        for (const p of free) {
            const sum = sitting(p.bottom)
            if (sum > weight) { weight = sum; base = p.bottom }
        }
        if (base < 0 || weight < best * 0.3) break
        // Letters with tails ("g", "p", "y") may be the most of a word: the baseline is then the row above their ends that many letters sit on
        for (const p of free) {
            const above = base - p.bottom
            if (above > line * 0.09 && above < line * 0.4) {
                const sum = sitting(p.bottom)
                if (sum >= weight * 0.5) { base = p.bottom; weight = sum }
            }
        }
        best = Math.max(best, weight)
        taken.push(base)
        const members = pieces.filter(p => Math.abs(p.bottom - base) <= tolerance)
        const heights = members.map(p => base - p.top).filter(v => v > 0)
        if (heights.length === 0) continue
        // something much taller than the others (a bracket, the picture of a button) is not a capital
        const usual = median(heights)
        const ordinary = heights.filter(v => v <= usual * 1.7)
        const highest = Math.max(...ordinary)
        const upper = ordinary.filter(v => v >= highest * 0.9)
        let cap = median(upper)
        if (!tall) cap = median(ordinary.filter(v => v <= usual * 1.2)) / SMALL_SHARE
        caps.push(cap)
        score += weight * (ordinary.length >= 2 ? 1 : 0.5)
    }
    if (caps.length === 0) return null
    return { cap: median(caps), lines: caps.length, score }
}

/**
 * Measures the capitals of the text `text` that stands in `rect` (pixels of the picture, RGBA) on `lines` lines, on a background of the brightness
 * `behind` (0..255; light letters are looked for on a dark one, dark letters on a light one, both in between). Null when the letters cannot be told apart.
 */
export function measureLetters(rgba: Uint8ClampedArray, width: number, height: number, rect: Box, text: string, lines: number, behind: number): Letters | null {
    const count = Math.max(1, Math.round(lines))
    // The number of lines (from the height of a line that the reader gave) and the brightness behind the text can both be wrong: when nothing is found
    // as they say, one or two lines are tried, and then letters of the other kind (light or dark)
    const counts = count > 2 ? [count, 1, 2] : [count]
    const light = behind < 105 ? [true] : (behind > 165 ? [false] : [true, false])
    const tries = light.length === 2 ? [light] : [light, [!light[0]]]
    for (const polarities of tries) {
        for (const n of counts) {
            // Letters take a good part of the height of a line: something much smaller is dirt of the picture or the holes inside big letters. A second
            // try (other lines, other letters) is asked for more
            const first = polarities === tries[0] && n === count
            const found = measureAs(rgba, width, height, rect, text, n, behind, polarities, first ? (n === 1 ? 0.4 : 0.28) : 0.48)
            if (found !== null) return found
        }
    }
    return null
}

function measureAs(rgba: Uint8ClampedArray, width: number, height: number, rect: Box, text: string, count: number, behind: number, polarities: boolean[], least: number): Letters | null {
    const line = rect.h / count
    if (line < 6 || rect.w < 6) return null
    const pad = Math.max(2, Math.round(line * 0.2))
    const x0 = Math.max(0, Math.floor(rect.x) - 2)
    const x1 = Math.min(width, Math.ceil(rect.x + rect.w) + 2, x0 + MAX_WIDTH)
    const y0 = Math.max(0, Math.floor(rect.y) - pad)
    const y1 = Math.min(height, Math.ceil(rect.y + rect.h) + pad)
    const w = x1 - x0, h = y1 - y0
    if (w < 6 || h < 8) return null
    const luma = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) {
        let o = ((y + y0) * width + x0) * 4
        for (let x = 0; x < w; x++, o += 4) luma[y * w + x] = (rgba[o] * 299 + rgba[o + 1] * 587 + rgba[o + 2] * 114) / 1000
    }
    const radius = Math.max(4, Math.round(line * 0.6))
    const tall = TALL.test(text)
    // "two lines" is sometimes one line in a high box: its letters may then be taller than half of the box
    const highest = (count <= 2 ? rect.h : line * 1.2) + 2
    const innerX = Math.max(0, Math.min(w - 1, Math.floor(rect.x) - x0)), innerY = Math.max(0, Math.min(h - 1, Math.floor(rect.y) - y0))
    const inner = { x: innerX, y: innerY, w: Math.max(1, Math.min(w - innerX, Math.ceil(rect.w))), h: Math.max(1, Math.min(h - innerY, Math.ceil(rect.h))) }
    let found: { cap: number; lines: number; score: number } | null = null
    for (const light of polarities) {
        // the brightness behind says nothing about letters of the other kind than it suggests: the picture itself is asked then
        const assumed = light ? (behind > 165 ? 255 : behind) : (behind < 105 ? 0 : behind)
        const result = capsOf(piecesOf(inkOf(luma, w, h, radius, light, inner, assumed), w, h, line, highest), line, count, tall)
        if (result !== null && (found === null || result.score > found.score)) found = result
    }
    // something taller than its line is not a letter
    if (found === null || found.cap < line * least || found.cap > (count === 2 && found.lines === 1 ? rect.h : line * 1.05) + 1) return null
    return { cap: found.cap, lines: found.lines }
}
