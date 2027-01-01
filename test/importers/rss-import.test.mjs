import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeRssEpisode, parseDurationSeconds, parseFeed } from '../../src/importers/rss-import.mjs';

test('RSS: itunes:duration wird als Sekunden übernommen; ungültige oder fehlende Werte bleiben unbekannt', async () => {
  for (const [value, expected] of [
    ['3600', 3600], ['59:59', 3599], ['90:00', 5400], ['1:02:03', 3723], ['28:49:46', 103786], [' 01:00:00 ', 3600],
    ['', undefined], ['abc', undefined], ['0', undefined], ['1:75', undefined], ['1:60:00', undefined],
    ['1:2:3:4', undefined], ['-5', undefined], [undefined, undefined],
  ]) assert.equal(parseDurationSeconds(value), expected, String(value));

  const entries = [
    ['valid', '<itunes:duration>01:02:03</itunes:duration>'],
    ['invalid', '<itunes:duration>lang</itunes:duration>'],
    ['missing', ''],
  ].map(([guid, duration]) => `<item>
    <guid isPermaLink="false">${guid}</guid>
    <title>Testfolge ${guid}</title>
    <pubDate>Mon, 09 Sep 2019 20:42:00 +0000</pubDate>
    <enclosure url="https://example.test/${guid}.mp3" type="audio/mpeg" length="123"/>
    ${duration}
  </item>`);
  const [valid, invalid, missing] = await parseFeed(
    `<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>${entries.join('')}</channel></rss>`,
  );
  assert.equal(normalizeRssEpisode(valid, []).durationSeconds, 3723);
  assert.equal('durationSeconds' in normalizeRssEpisode(invalid, []), false);
  assert.equal('durationSeconds' in normalizeRssEpisode(missing, []), false);
});
