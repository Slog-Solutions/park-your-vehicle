import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// Pure regex parser test replicating frontend formatAiMarkdown logic
function parseAiMarkdownToString(rawText) {
  if (!rawText) return '';

  const lines = rawText.split('\n');

  return lines
    .map((line) => {
      const tokenRegex =
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)|`([^`]+)`|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*/g;

      let result = '';
      let lastIndex = 0;
      let match;

      while ((match = tokenRegex.exec(line)) !== null) {
        if (match.index > lastIndex) {
          result += line.slice(lastIndex, match.index);
        }

        if (match[1] && match[2]) {
          result += `<LINK:${match[1]}:${match[2]}>`;
        } else if (match[3]) {
          result += `<URL:${match[3]}>`;
        } else if (match[4]) {
          result += `<CODE:${match[4]}>`;
        } else if (match[5]) {
          result += `<BOLD:${match[5].toUpperCase()}>`;
        } else if (match[6]) {
          result += `<BOLD:${match[6].toUpperCase()}>`;
        }

        lastIndex = match.index + match[0].length;
      }

      if (lastIndex < line.length) {
        result += line.slice(lastIndex);
      }

      return result;
    })
    .join('\n');
}

describe('AI Chat Markdown Emphasis & Parsing', () => {
  it('converts **5 to 7 business days** to bold uppercase without asterisks', () => {
    const input = 'Refunds may take **5 to 7 business days**.';
    const parsed = parseAiMarkdownToString(input);
    assert.equal(parsed, 'Refunds may take <BOLD:5 TO 7 BUSINESS DAYS>.');
    assert.equal(parsed.includes('*'), false);
  });

  it('converts *Open Directions* to bold uppercase without asterisks', () => {
    const input = 'You can use *Open Directions* to find the parking location.';
    const parsed = parseAiMarkdownToString(input);
    assert.equal(
      parsed,
      'You can use <BOLD:OPEN DIRECTIONS> to find the parking location.'
    );
    assert.equal(parsed.includes('*'), false);
  });

  it('handles multiple emphasized phrases correctly in a single response', () => {
    const input =
      'Please select **Pink Parking** or tap *Open Directions* for your **Booking #BK999**.';
    const parsed = parseAiMarkdownToString(input);
    assert.equal(
      parsed,
      'Please select <BOLD:PINK PARKING> or tap <BOLD:OPEN DIRECTIONS> for your <BOLD:BOOKING #BK999>.'
    );
  });

  it('preserves URLs, code blocks, lists, and line breaks without corruption', () => {
    const input =
      '• Step 1: Visit https://parkyourvehicles.com/bookings\n' +
      '• Step 2: Run `verifyKyc()` in terminal\n' +
      '• Step 3: Check **verified status** on the page.';

    const parsed = parseAiMarkdownToString(input);
    assert.match(parsed, /• Step 1: Visit <URL:https:\/\/parkyourvehicles\.com\/bookings>/);
    assert.match(parsed, /• Step 2: Run <CODE:verifyKyc\(\)>/);
    assert.match(parsed, /• Step 3: Check <BOLD:VERIFIED STATUS>/);
  });
});
