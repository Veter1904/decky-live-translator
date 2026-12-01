import { install, video } from './realcanvas'
install()
import { setReaderMode } from 'E:/Greenlight/packages/desktop/renderer/lib/translator/ocr'
import { initPpocr, setWordList } from 'E:/Greenlight/packages/desktop/renderer/lib/translator/ppocr'
import ElementsEngine from 'E:/Greenlight/packages/desktop/renderer/lib/translator/elements'
const sharp = require('E:/Greenlight/node_modules/sharp')
const fs = require('fs'), path = require('path')

// usage: node paratest.cjs <dir of make_dialog_frames.py> [only]     (needs PPOCR_HOME)     DBG=1 prints what is shown
// Is a dialogue of wrapped lines translated as one text, and do the items of a menu stay separate?
const dir = process.argv[2]
const only = process.argv[3]
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
// how alike two texts are (share of the letter pairs of `a` that are in `b`)
function alike(a: string, b: string): number {
    const x = norm(a), y = norm(b)
    if (x.length < 2) return y.includes(x) ? 1 : 0
    let found = 0
    for (let i = 0; i + 1 < x.length; i++) if (y.includes(x.slice(i, i + 2))) found++
    return found / (x.length - 1)
}

async function main() {
    const home = process.env.PPOCR_HOME || 'ppocr'
    const models = home + '/models'
    await initPpocr(require(home + '/node_modules/onnxruntime-node'), path.join(models, 'det.onnx'), path.join(models, 'rec.onnx'), fs.readFileSync(path.join(models, 'keys.txt'), 'utf8'))
    setWordList(fs.readFileSync(path.join(__dirname, '../../assets/ocr/words-en.txt'), 'utf8'))
    setReaderMode('both')
    const tally: Record<string, [number, number]> = {}
    for (const file of fs.readdirSync(dir).filter((f: string) => f.endsWith('.png') && (!only || f.includes(only))).sort()) {
        const { data, info } = await sharp(path.join(dir, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        video.videoWidth = info.width; video.videoHeight = info.height
        video.data = new Uint8ClampedArray(data.buffer, data.byteOffset, data.length)
        const truth: { kind: 'dialog' | 'menu'; texts: string[] } = JSON.parse(fs.readFileSync(path.join(dir, file.replace('.png', '.json')), 'utf8'))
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
            if (quiet >= 2500 && Date.now() - t0 >= 5000) break
        }
        const shown: string[] = segments.map(s => s.original)
        // where each plate is and the colour of its letters
        const where: string[] = segments.map(s => `y${Math.round(s.rect.y * info.height)} h${Math.round(s.rect.h * info.height)} ${s.foreground}`)
        // BOXES=1: the places of text the detector and the scout found (pixels), and how many lines the detector saw in each
        if (process.env.BOXES) {
            const px = (b: any) => `x${Math.round(b.x * info.width)} y${Math.round(b.y * info.height)} w${Math.round(b.w * info.width)} h${Math.round(b.h * info.height)}`
            console.log('  detector:', (engine as any)._detected.map((b: any) => px(b) + ' (' + b.lines + ')').join(' | '))
            console.log('  places:  ', (engine as any)._elements.map((e: any) => px(e.rect) + ' ' + e.state + (e.detected ? ' det' : '')).join(' | '))
        }
        engine.stop()
        // dialogue: one shown text holds all the lines. menu: every item is shown, and no shown text holds two items
        const whole = truth.texts.join(' ')
        const good = truth.kind === 'dialog'
            ? shown.some(s => alike(whole, s) >= 0.9 && truth.texts.every(t => alike(t, s) >= 0.8))
            : truth.texts.every(t => shown.some(s => alike(t, s) >= 0.8)) && shown.every(s => truth.texts.filter(t => norm(s).includes(norm(t))).length <= 1)
        const key = truth.kind === 'dialog' ? 'dialogue, spacing ' + file.replace('.png', '').split('_').pop() : 'menu, spacing ' + file.replace('.png', '').split('_').pop()
        tally[key] = tally[key] ?? [0, 0]
        tally[key][1]++
        if (good) tally[key][0]++
        console.log(good ? 'ok  ' : 'FAIL', file)
        if (!good || process.env.DBG) shown.forEach((s, i) => console.log('        ' + JSON.stringify(s) + (process.env.DBG ? '   ' + where[i] : '')))
    }
    console.log('---------- dialogues shown as one text / menus with separate items')
    for (const key of Object.keys(tally).sort()) console.log(key.padEnd(26), tally[key][0] + '/' + tally[key][1])
    process.exit(0)
}
main()
