// iCalendar uses UTC instants and CRLF, and folds lines at 75 UTF-8 bytes.
const utc = (date: Date) => date.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
const escapeText = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
const encoder = new TextEncoder();

function fold(line: string) {
  let bytes = 0;
  let result = '';
  for (const letter of line) {
    const length = encoder.encode(letter).length;
    if (bytes + length > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += letter;
    bytes += length;
  }
  return result;
}

export function bookingCalendar(event: {
  id: string;
  title: string;
  begins: Date;
  minutes: number;
  description: string;
  url: string;
}, now = new Date()) {
  const end = new Date(event.begins.getTime() + event.minutes * 60_000);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The BAYSE Club//Live classes//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.id}@thebayseclub.com`,
    `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(event.begins)}`,
    `DTEND:${utc(end)}`,
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    `URL:${event.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n');
}
