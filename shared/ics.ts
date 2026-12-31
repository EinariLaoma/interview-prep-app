/** 生成系统日历事件，提前一天和一小时各提醒一次。 */
export type CalEvent = { id: string; title: string; start: string; minutes?: number; location?: string; note?: string; url?: string }
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\r?\n/g, '\\n')
const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')
/** RFC 5545 要求每行不超过 75 字节，中文按 UTF-8 计。 */
function fold(line: string) {
  const enc = new TextEncoder()
  let out = '', size = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (size + n > 73) { out += '\r\n '; size = 1 }
    out += ch; size += n
  }
  return out
}
export function ics(e: CalEvent, now = Date.now()) {
  const start = Date.parse(e.start)
  if (!Number.isFinite(start)) throw Error('时间无效')
  const alarm = (t: string) => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title), 'TRIGGER:' + t, 'END:VALARM']
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zhitu//CN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:' + e.id + '@zhitu', 'DTSTAMP:' + utc(now), 'DTSTART:' + utc(start), 'DTEND:' + utc(start + (e.minutes ?? 60) * 60000),
    'SUMMARY:' + esc(e.title), ...(e.location ? ['LOCATION:' + esc(e.location)] : []), ...(e.note ? ['DESCRIPTION:' + esc(e.note)] : []), ...(e.url ? ['URL:' + e.url] : []),
    ...alarm('-P1D'), ...alarm('-PT1H'), 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}
