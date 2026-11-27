import { install, video } from './realcanvas'
install()
import { setReaderMode } from 'E:/Greenlight/packages/desktop/renderer/lib/translator/ocr'
import { initPpocr, setWordList } from 'E:/Greenlight/packages/desktop/renderer/lib/translator/ppocr'
import ElementsEngine from 'E:/Greenlight/packages/desktop/renderer/lib/translator/elements'
import { measureLetters } from '../../engine/letters'
const sharp = require('E:/Greenlight/node_modules/sharp')
const fs = require('fs'), path = require('path')

// usage: node sizetest.cjs <dir of make_size_frames.py> [only]     ENGINE=1 READER=both: the boxes come from the engine (as on the Deck); without it
// boxes like a detector's are made around the truth. How far is the size of the capitals from the truth: with the box (0.6.5) and with the letters.
const dir = process.argv[2]
const only = process.argv[3]
// capital letters of the font of the plates (Motiva Sans, Noto Sans), as a share of the font size
const PLATE_CAP = 0.71
const ONE_LINE_SHARE = 0.76

interface Line { text: string; font: string; size: number; style: string; cap: number; baseline: number; box: number[] }
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
let seed = 5
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

// the capitals a plate of 0.6.5 gets from the box (render.ts)
const boxCap = (h: number, lineHeight: number) => Math.min(56, Math.max(12, Math.min(lineHeight, h * ONE_LINE_SHARE) * 1.02)) * PLATE_CAP

const results: Array<{ line: Line; old: number; neu: number | null; ms: number }> = []

function judge(line: Line, rect: { x: number; y: number; w: number; h: number }, lineHeight: number, behind: number, text: string, lines: number) {
    const t = process.hrtime.bigint()
    const found = measureLetters(video.data, video.videoWidth, video.videoHeight, rect, text, lines, behind)
    const ms = Number(process.hrtime.bigint() - t) / 1e6
    results.push({ line, old: boxCap(rect.h, lineHeight) / line.cap - 1, neu: found === null ? null : found.cap / line.cap - 1, ms })
    if (process.env.DBG) {
        const r = results[results.length - 1]
        if (r.neu === null || Math.abs(r.neu) > 0.1) console.log('  ', line.style.padEnd(8), line.font.padEnd(13), 'cap', line.cap, 'got', found?.cap ?? '-', 'box', Math.round(rect.h), 'lh', Math.round(lineHeight), JSON.stringify(text))
    }
}

function lumaMedian(r: { x: number; y: number; w: number; h: number }): number {
    const values: number[] = []
    for (let y = Math.max(0, Math.floor(r.y)); y < Math.min(video.videoHeight, r.y + r.h); y += 2) for (let x = Math.max(0, Math.floor(r.x)); x < Math.min(video.videoWidth, r.x + r.w); x += 2) {
        const o = (y * video.videoWidth + x) * 4
        values.push((video.data[o] * 299 + video.data[o + 1] * 587 + video.data[o + 2] * 114) / 1000)
    }
    values.sort((a, b) => a - b)
    return values[Math.floor(values.length / 2)] ?? 0
}

async function main() {
    if (process.env.ENGINE) {
        const models = (process.env.PPOCR_HOME || 'ppocr') + '/models'
        await initPpocr(require((process.env.PPOCR_HOME || 'ppocr') + '/node_modules/onnxruntime-node'), path.join(models, 'det.onnx'), path.join(models, 'rec.onnx'), fs.readFileSync(path.join(models, 'keys.txt'), 'utf8'))
        setWordList(fs.readFileSync('E:/decky-live-translator/assets/ocr/words-en.txt', 'utf8'))
        setReaderMode('both')
    }
    for (const file of fs.readdirSync(dir).filter((f: string) => f.endsWith('.png') && (!only || f.includes(only))).sort()) {
        const { data, info } = await sharp(path.join(dir, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        video.videoWidth = info.width; video.videoHeight = info.height
        video.data = new Uint8ClampedArray(data.buffer, data.byteOffset, data.length)
        const truth: Line[] = JSON.parse(fs.readFileSync(path.join(dir, file.replace('.png', '.json')), 'utf8'))
        if (!process.env.ENGINE) {
            for (const line of truth) {
                const [x0, y0, x1, y1] = line.box
                const top = line.cap * (0.1 + 0.35 * random()), bottom = line.cap * (0.1 + 0.35 * random()), side = line.cap * 0.3 * random()
                const rect = { x: x0 - side, y: y0 - top, w: x1 - x0 + 2 * side, h: y1 - y0 + top + bottom }
                judge(line, rect, rect.h, lumaMedian(rect), line.text, 1)
            }
            continue
        }
        let segments: any[] = []
        const engine = new ElementsEngine({
            getVideo: () => video, getBox: () => ({ width: video.videoWidth, height: video.videoHeight }),
            getSettings: () => ({ fit: 'default', source: 'en', target: 'uk', color: 'light', panels: true }), getManualRegions: () => [],
            translate: async (text: string) => 'UA[' + text + ']',
            onResults: (r: any[]) => { segments = r.flatMap(i => i.result.segments) }, onStatus: () => { /* quiet */ },
        } as any)
        engine.start()
        const t0 = Date.now(); let quiet = 0
        while (Date.now() - t0 < 60000) {
            await new Promise(r => setTimeout(r, 250))
            quiet = (engine as any)._elements.some((e: any) => e.reading || e.dirty || e.state === 'new') ? 0 : quiet + 250
            if (quiet >= 2000 && Date.now() - t0 >= 3000) break
        }
        const shown = segments.slice()
        engine.stop()
        const W = video.videoWidth, H = video.videoHeight
        let matched = 0
        for (const line of truth) {
            const cy = (line.box[1] + line.box[3]) / 2, cx = (line.box[0] + line.box[2]) / 2
            const segment = shown.find(s => cy >= s.rect.y * H && cy <= (s.rect.y + s.rect.h) * H && cx >= s.rect.x * W && cx <= (s.rect.x + s.rect.w) * W && s.rect.h * H < line.cap * 3 && norm(s.original).length >= norm(line.text).length * 0.6)
            if (!segment) continue
            matched++
            const rect = { x: segment.rect.x * W, y: segment.rect.y * H, w: segment.rect.w * W, h: segment.rect.h * H }
            const bg = segment.background
            judge(line, rect, segment.lineHeight * H, (bg[0] * 299 + bg[1] * 587 + bg[2] * 114) / 1000, segment.original, Math.max(1, Math.round(segment.rect.h / Math.max(0.001, segment.lineHeight))))
        }
        console.log(file, 'lines found by the engine', matched + '/' + truth.length)
    }
    const report = (name: string, errors: Array<number>, total: number) => {
        const abs = errors.map(Math.abs).sort((a, b) => a - b)
        const share = (limit: number) => (100 * abs.filter(e => e <= limit).length / total).toFixed(0) + '%'
        const signed = errors.slice().sort((a, b) => a - b)
        console.log(name.padEnd(22), 'lines', errors.length + '/' + total, ' median error', (100 * abs[Math.floor(abs.length / 2)]).toFixed(1) + '%', ' median signed', (100 * signed[Math.floor(signed.length / 2)]).toFixed(1) + '%', ' within 10%:', share(0.1), ' within 20%:', share(0.2), ' off by more than 30%:', abs.filter(e => e > 0.3).length)
    }
    console.log('---------- size of the capitals against the truth')
    report('from the box (0.6.5)', results.map(r => r.old), results.length)
    report('from the letters', results.filter(r => r.neu !== null).map(r => r.neu as number), results.length)
    report('letters, else box', results.map(r => r.neu === null ? r.old : r.neu), results.length)
    for (const style of Array.from(new Set(results.map(r => r.line.style)))) { const of = results.filter(r => r.line.style === style); report('  ' + style, of.map(r => r.neu === null ? r.old : r.neu), of.length) }
    const times = results.map(r => r.ms).sort((a, b) => a - b)
    console.log('time of one measurement: median', times[Math.floor(times.length / 2)].toFixed(2), 'ms, 95 %', times[Math.floor(times.length * 0.95)].toFixed(2), 'ms')
    process.exit(0)
}
main()
