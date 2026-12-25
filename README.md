# SheetPair

[![Checks](https://github.com/Drfrostys/sheetpair/actions/workflows/checks.yml/badge.svg)](https://github.com/Drfrostys/sheetpair/actions/workflows/checks.yml)

Find what changed between two CSV exports. Match records by one or two columns, spot changed cells and see which rows need a human decision. Runs in a browser or from the command line with no packages to install.

**[Try the example](https://rawcdn.githack.com/Drfrostys/sheetpair/497717f2cb426eb9a3119aaaaed0f5b0d700cd72/index.html)** · **[Download the ZIP](https://github.com/Drfrostys/sheetpair/archive/refs/heads/main.zip)** · [Sample exports](examples) · [Report an issue](https://github.com/Drfrostys/sheetpair/issues)

## Try the inventory example

Extract the ZIP and open `index.html` with the JS and CSS files beside it. The example has a comma-separated export and a newer semicolon-separated export. Rows and columns have moved.

1. Select **Review**. Both stores sell the same walnut tray, so SKU alone cannot tell us which stock count changed.
2. Open the group to see the four original rows and their line numbers.
3. Choose **Location** as the second key, or try **Suggest key**. One store's stock fell from 7 to 6. The other stayed at 8.

| Match on | Changed | Added | Removed | Review | Unchanged |
| --- | ---: | ---: | ---: | ---: | ---: |
| SKU | 3 | 2 | 1 | 1 | 4 |
| SKU + Location | 4 | 2 | 1 | 0 | 5 |

![SheetPair showing the bundled inventory comparison](preview.jpg)

## Compare your own files

Clear the example. Drop a UTF-8 file on each slot, or select a slot to paste data. Confirm the keys after changing a file. Open any result to see every column in the matching records. The table shows the first changed value and the number of additional changes.

- **Keys** use exact strings. Blank keys each form a separate review group. Multiple rows with the same key on either side form a single review group. No row is silently paired by position.
- **Suggestions** score uniqueness and overlap in up to 500 rows per file across up to ten candidate columns. A suggested key can be wrong. Check it before relying on the report.
- **Values** use exact text unless you enable trimming or decimal comparison. Decimal matching treats `3.20` and `3,2` as equal without floating-point conversion. It preserves leading-zero identifiers like `007`. Leave it off for thousands separators and mixed formats.
- **Schema** changes appear separately. Only common non-key fields determine the status of a matched group. Column names are trimmed and case-sensitive.
- **Reports** cover all groups regardless of filters. Counts only omits all headings and cell values. Full changes includes the underlying rows of all groups except unchanged ones. Review that file before sharing. The viewer shows up to 25 rows per side of a large group.

The app has no upload service, storage or analytics. For private exports, use an inspected local copy offline. Use invented rows when filing a public issue.

## Command line

Node.js 20 or later. The default output contains counts only.

```sh
node cli.js examples/before.csv examples/after.csv --key SKU
node cli.js examples/before.csv examples/after.csv --key SKU --key Location --full
node cli.js examples/before.csv examples/after.csv --key SKU --trim --decimals --check
```

In `--check` mode, exit 1 means differences, ambiguous keys or schema changes. Exit 2 indicates invalid input or options. The last example intentionally exits 1. The CLI requires explicit keys.

```js
const {parse, diff, report} = require('./engine.js')
const before = parse('id,qty\n001,4')
const after = parse('qty;id\n7;001')
const result = diff(before, after, ['id'])
console.log(result.items[0].changes) // [{ column: 'qty', from: '4', to: '7' }]
console.log(report(result, true)) // counts only
```

## Limits and development

Supports comma, semicolon, tab and pipe separators, escaped double quotes, quoted newlines and an optional UTF-8 BOM. Malformed rows and empty or repeated headings stop the comparison. Use up to 6 MB, 3 million UTF-16 code units, 20,000 data records, 150 columns, 128 characters per heading and 300,000 data cells per file. Spreadsheet workbooks must first be exported as CSV.

Run `npm test` to check parsing, matching, summaries and CLI behavior. Contributions should include small fictional fixtures with expected counts. The initial implementation and tests were prepared with Codex assistance.

## Single-file version

Run `npm run build` with Node.js 20 or newer. Copy `dist/index.html` anywhere and open it offline. The page contains the CSS and JavaScript, with no external dependencies. The included Vercel configuration serves the `dist` folder.

The live example uses a public CDN pinned to the first release. Select **Open the page** if the CDN shows its content notice. Use only invented samples there. Keep private data on an inspected offline copy.

MIT license.
