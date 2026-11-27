import { install, video } from './realcanvas'
install()
import { setReaderMode } from 'E:/Greenlight/packages/desktop/renderer/lib/translator/ocr'
import { initPpocr, setWordList } from 'E:/Greenlight/packages/desktop/renderer/lib/translator/ppocr'
import ElementsEngine from 'E:/Greenlight/packages/desktop/renderer/lib/translator/elements'
import { measureLetters } from '../../engine/letters'
import { findStops } from '../../engine/obstacles'
const sharp = require('E:/Greenlight/node_modules/sharp')
const fs = require('fs'), path = require('path')

// usage: node sizepreview.cjs <out dir> <name=frame.png> ...    For every frame the engine runs, and a page is written (<name>-old.html, <name>-new.html)
// that draws the plates over the frame with the layout code of the plugin: sizes from the boxes (0.6.5) and from the letters. Build preview.js first.
const out = process.argv[2]
const dictionary: Record<string, string> = {
    'thrust:': 'Тяга:', 'brake:': 'Гальмо:', 'steer:': 'Кермо:', 'thrust': 'Тяга', 'brake': 'Гальмо', 'steer': 'Кермо', 'continue': 'Продовжити', 'new game': 'Нова гра', 'load game': 'Завантажити гру',
    'options': 'Налаштування', 'credits': 'Автори', 'exit to desktop': 'Вийти на робочий стіл', 'navigate': 'Навігація', 'select': 'Вибрати', 'legend': 'Умовні позначки', 'current location': 'Поточне місце',
    'station': 'Станція', 'platform': 'Платформа', 'transit relay': 'Транзитне реле', 'wonder': 'Диво', 'horror': 'Жах', 'something ghastly': 'Щось моторошне', 'something grave': 'Щось поважне',
    'something that glisters': 'Щось блискуче', 'something to crave': 'Щось жадане', 'blue kingdom transit relay': 'Транзитне реле Синього королівства', 'the reach': 'Простір', 'bugs & technical help': 'Помилки та технічна допомога',
}
const translit = (text: string) => {
    const map: any = { a: 'а', b: 'б', c: 'к', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'і', j: 'дж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'к', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', x: 'кс', y: 'и', z: 'з' }
    return text.replace(/[A-Za-z]+/g, (w) => { const t = w.toLowerCase().split('').map((c) => map[c] ?? c).join(''); const up = w[0] === w[0].toUpperCase() ? t[0].toUpperCase() + t.slice(1) : t; return w.length > 3 ? up + 'ть' : up })
}

async function main() {
    const models = (process.env.PPOCR_HOME || 'ppocr') + '/models'
    await initPpocr(require((process.env.PPOCR_HOME || 'ppocr') + '/node_modules/onnxruntime-node'), path.join(models, 'det.onnx'), path.join(models, 'rec.onnx'), fs.readFileSync(path.join(models, 'keys.txt'), 'utf8'))
    setWordList(fs.readFileSync('E:/decky-live-translator/assets/ocr/words-en.txt', 'utf8'))
    setReaderMode('both')
    fs.mkdirSync(out, { recursive: true })
    for (const argument of process.argv.slice(3)) {
        const [name, file] = argument.split('=')
        const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        video.videoWidth = info.width; video.videoHeight = info.height
        video.data = new Uint8ClampedArray(data.buffer, data.byteOffset, data.length)
        let results: any[] = []
        const engine = new ElementsEngine({
            getVideo: () => video, getBox: () => ({ width: video.videoWidth, height: video.videoHeight }),
            getSettings: () => ({ fit: 'default', source: 'en', target: 'uk', color: 'light', panels: true }), getManualRegions: () => [],
            translate: async (text: string) => dictionary[text.trim().toLowerCase()] ?? translit(text),
            onResults: (r: any[]) => { results = JSON.parse(JSON.stringify(r)) }, onStatus: () => { /* quiet */ },
        } as any)
        engine.start()
        const t0 = Date.now(); let quiet = 0
        while (Date.now() - t0 < 60000) {
            await new Promise(r => setTimeout(r, 250))
            quiet = (engine as any)._elements.some((e: any) => e.reading || e.dirty || e.state === 'new') ? 0 : quiet + 250
            if (quiet >= 2000 && Date.now() - t0 >= 3000) break
        }
        const kept = results
        engine.stop()
        const W = video.videoWidth, H = video.videoHeight
        let all = 0, measured = 0
        const note = (withLetters: boolean) => ({
            results: kept.map((item: any) => ({
                id: item.id, segments: item.result.segments.map((s: any) => {
                    const rect = { x: s.rect.x * W, y: s.rect.y * H, w: s.rect.w * W, h: s.rect.h * H }
                    const stops = findStops(video.data, W, H, rect, s.lineHeight * H, s.background)
                    let cap: number | undefined
                    if (withLetters) {
                        const bg = s.background
                        const found = measureLetters(video.data, W, H, rect, s.original, Math.max(1, Math.round(s.rect.h / Math.max(0.001, s.lineHeight))), (bg[0] * 299 + bg[1] * 587 + bg[2] * 114) / 1000)
                        all++
                        if (found !== null) { measured++; cap = found.cap / H }
                        console.log('  ', name, JSON.stringify(s.original.slice(0, 30)).padEnd(34), 'box', Math.round(rect.h), 'lh', Math.round(s.lineHeight * H), 'cap', found === null ? '-' : found.cap)
                    }
                    return { o: s.original, t: s.translated, r: s.rect, lh: s.lineHeight, c: s.centered, bg: s.background, fg: s.foreground, cap, sl: stops.left === undefined ? undefined : stops.left / W, sr: stops.right === undefined ? undefined : stops.right / W }
                }),
            })),
        })
        for (const [kind, letters] of [['old', false], ['new', true]] as const) {
            const html = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000"><div id="stage"></div><script>window.NOTE=' + JSON.stringify(note(letters)).replace(/</g, '\\u003c') +
                ';window.FRAME=' + JSON.stringify({ src: 'file:///' + path.resolve(file).replace(/\\/g, '/'), w: W, h: H }) + '</script><script src="file:///' + path.resolve(__dirname, '../preview/preview.js').replace(/\\/g, '/') + '"></script>'
            fs.writeFileSync(path.join(out, name + '-' + kind + '.html'), html)
        }
        console.log(name, 'plates', all, 'measured from the letters', measured)
    }
    process.exit(0)
}
main()
